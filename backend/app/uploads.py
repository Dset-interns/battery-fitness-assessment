"""Resumable upload of one video or photo, confirmed by hash and size.

The phone starts an upload (declaring the size and the SHA-256 it computed over the stored file), then sends the bytes in order with byte ranges, and
asks for completion. The server checks, at the end, that it holds exactly the declared bytes; for a video it also checks that the attempt's signed
declaration was verified with the device's registered key and that the hash and size inside the declaration are the same ones. Only then does it answer
with a confirmation, and only on that confirmation may the phone delete its copy.

* Resume: GET the upload to learn the offset; a chunk must start exactly at it (otherwise 409 with the offset), so a repeated or reordered chunk can never
  corrupt the file. A chunk that was already received is answered with the current offset, so a retry is harmless.
* Nothing is trusted from the phone: size and hash are recomputed from the bytes; a mismatch deletes the partial file and refuses (422).
"""

from __future__ import annotations

import datetime as dt
import hashlib
import os
import re
import uuid
from typing import NoReturn

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import schemas
from .devices import check_bound, get_session
from .models import Athlete, Attempt, Media, Upload, utcnow
from .security import bound_device, require

MAX_CHUNK_BYTES = 8 * 1048576
router = APIRouter(tags=["media"])


def _state(u: Upload, chunk: int) -> schemas.UploadState:
    return schemas.UploadState(
        upload_id=u.id, status=u.status, offset=u.offset, size_bytes=u.size_bytes, chunk_bytes=chunk
    )


def _own(u: Upload | None, request: Request) -> Upload:
    if u is None:
        raise HTTPException(404, "Unknown upload")
    check_bound(request, u.device_id)
    return u


def _part_path(request: Request, athlete_uid: str, upload_id: str) -> str:
    folder = os.path.join(request.app.state.settings.media_dir, athlete_uid)
    os.makedirs(folder, exist_ok=True)
    return os.path.join(folder, upload_id + ".part")


@router.post(
    "/v1/uploads",
    response_model=schemas.UploadState,
    dependencies=[require("device")],
    summary="Start (or resume) an upload",
)
def start_upload(body: schemas.UploadStart, request: Request, s: Session = Depends(get_session)) -> schemas.UploadState:
    settings = request.app.state.settings
    ath = s.get(Athlete, body.athlete_uid)
    if ath is None:
        raise HTTPException(404, "Unknown athlete: sync the athlete first")
    check_bound(request, ath.device_id)
    if body.size_bytes > settings.max_media_mb * 1048576:
        raise HTTPException(413, f"File is larger than {settings.max_media_mb} MB")
    if body.kind == "video":
        # No video is accepted without a verified signed declaration that names exactly this file.
        if not body.attempt_id:
            raise HTTPException(422, "A video upload needs the attempt_id of the attempt it belongs to")
        at = s.scalar(
            select(Attempt).where(
                Attempt.athlete_uid == body.athlete_uid,
                Attempt.test_key == body.test_key,
                Attempt.attempt_id == body.attempt_id,
            )
        )
        if at is None:
            raise HTTPException(404, "Unknown attempt: sync the attempt first")
        if at.declaration_ok is not True:
            raise HTTPException(422, f"DECLARATION_NOT_VERIFIED: {at.declaration_reason or 'no signed declaration'}")
        if at.video_sha256 != body.sha256:
            raise HTTPException(
                422, "DECLARATION_MISMATCH: the declared SHA-256 is not the one in the signed declaration"
            )
    done = s.scalar(select(Media).where(Media.athlete_uid == body.athlete_uid, Media.key == body.key))
    u = s.scalar(select(Upload).where(Upload.athlete_uid == body.athlete_uid, Upload.key == body.key))
    if u is not None:
        if (u.sha256, u.size_bytes) != (body.sha256, body.size_bytes):
            raise HTTPException(409, "An upload with this key exists with a different size or hash")
        return _state(u, settings.chunk_bytes)
    if done is not None and (done.sha256, done.size_bytes) == (body.sha256, body.size_bytes):
        raise HTTPException(409, "ALREADY_STORED: this exact file is already on the server")
    uid = str(uuid.uuid4())
    u = Upload(
        id=uid,
        device_id=ath.device_id,
        athlete_uid=body.athlete_uid,
        test_key=body.test_key,
        attempt_id=body.attempt_id,
        key=body.key,
        kind=body.kind,
        mime=body.mime,
        size_bytes=body.size_bytes,
        sha256=body.sha256,
        part_path=_part_path(request, body.athlete_uid, uid),
    )
    s.add(u)
    s.commit()
    return _state(u, settings.chunk_bytes)


@router.get(
    "/v1/uploads/{upload_id}",
    response_model=schemas.UploadState,
    dependencies=[require("device")],
    summary="Where an upload stands (for resuming)",
)
def get_upload(upload_id: str, request: Request, s: Session = Depends(get_session)) -> schemas.UploadState:
    u = _own(s.get(Upload, upload_id), request)
    return _state(u, request.app.state.settings.chunk_bytes)


_RANGE = re.compile(r"^bytes (\d+)-(\d+)/(\d+)$")


@router.put(
    "/v1/uploads/{upload_id}",
    response_model=schemas.UploadState,
    dependencies=[require("device")],
    summary="Send the next bytes (Content-Range)",
)
async def put_chunk(upload_id: str, request: Request, s: Session = Depends(get_session)) -> schemas.UploadState:
    u = _own(s.get(Upload, upload_id), request)
    chunk_bytes = request.app.state.settings.chunk_bytes
    if u.status != "open":
        raise HTTPException(409, "This upload is already complete")
    m = _RANGE.match(request.headers.get("content-range", ""))
    if not m:
        raise HTTPException(400, "Content-Range: bytes first-last/total is required")
    first, last, total = int(m[1]), int(m[2]), int(m[3])
    if total != u.size_bytes or last < first or last >= total:
        raise HTTPException(400, "Content-Range does not fit the declared size")
    if last < u.offset:  # a chunk already received: a harmless retry
        return _state(u, chunk_bytes)
    if first != u.offset:
        raise HTTPException(
            409, f"OFFSET_MISMATCH: the next byte expected is {u.offset}", headers={"Upload-Offset": str(u.offset)}
        )
    data = await request.body()
    if len(data) != last - first + 1 or len(data) > MAX_CHUNK_BYTES:
        raise HTTPException(400, "The body is not the length the Content-Range says (or exceeds 8 MiB)")
    with open(u.part_path, "r+b" if os.path.exists(u.part_path) else "wb") as out:
        out.seek(u.offset)
        out.truncate(u.offset)  # drop anything past the confirmed offset (a chunk that was cut short earlier)
        out.write(data)
    u.offset = last + 1
    s.commit()
    return _state(u, chunk_bytes)


@router.post(
    "/v1/uploads/{upload_id}/complete",
    response_model=schemas.UploadConfirmation,
    dependencies=[require("device")],
    summary="Finish: check size and SHA-256, and confirm",
)
def complete_upload(upload_id: str, request: Request, s: Session = Depends(get_session)) -> schemas.UploadConfirmation:
    settings = request.app.state.settings
    u = _own(s.get(Upload, upload_id), request)
    media = s.scalar(select(Media).where(Media.athlete_uid == u.athlete_uid, Media.key == u.key))
    if u.status == "complete" and media is not None:
        return schemas.UploadConfirmation(
            key=u.key, kind=u.kind, size_bytes=media.size_bytes, sha256=media.sha256, confirmed=True
        )
    if u.offset != u.size_bytes:
        raise HTTPException(
            409, f"INCOMPLETE: {u.offset} of {u.size_bytes} bytes received", headers={"Upload-Offset": str(u.offset)}
        )

    def refuse(code: str, text: str) -> NoReturn:
        try:
            os.remove(u.part_path)
        except FileNotFoundError:
            pass
        u.offset = 0
        s.commit()
        raise HTTPException(422, f"{code}: {text}")

    h, size = hashlib.sha256(), 0
    with open(u.part_path, "rb") as f:  # recomputed from the bytes on disk, never taken from the phone
        while chunk := f.read(1 << 20):
            size += len(chunk)
            h.update(chunk)
    if size != u.size_bytes:
        refuse("SIZE_MISMATCH", "the stored size is not the declared size")
    if h.hexdigest() != u.sha256:
        refuse("HASH_MISMATCH", "the SHA-256 of the received bytes is not the declared one")
    if u.kind == "video":  # the signed declaration must name exactly these bytes
        at = s.scalar(
            select(Attempt).where(
                Attempt.athlete_uid == u.athlete_uid, Attempt.test_key == u.test_key, Attempt.attempt_id == u.attempt_id
            )
        )
        decl_bytes = (at.declaration or {}).get("video_bytes") if at else None
        if at is None or at.declaration_ok is not True or at.video_sha256 != h.hexdigest() or decl_bytes != size:
            refuse("DECLARATION_MISMATCH", "the signed declaration does not describe these bytes")
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", u.key)[:100]
    final = os.path.join(os.path.dirname(u.part_path), safe)
    os.replace(u.part_path, final)
    until = utcnow() + dt.timedelta(days=settings.retention_days) if settings.retention_days > 0 else None
    if media is None:
        media = Media(
            athlete_uid=u.athlete_uid,
            key=u.key,
            test_key=u.test_key,
            kind=u.kind,
            size_bytes=size,
            sha256=u.sha256,
            path=final,
        )
        s.add(media)
    media.attempt_id, media.mime, media.size_bytes, media.sha256, media.path, media.uploaded_at, media.retain_until = (
        u.attempt_id,
        u.mime,
        size,
        u.sha256,
        final,
        utcnow(),
        until,
    )
    u.status = "complete"
    s.commit()
    return schemas.UploadConfirmation(key=u.key, kind=u.kind, size_bytes=size, sha256=u.sha256, confirmed=True)


_ = bound_device  # (re-exported for the tests)
