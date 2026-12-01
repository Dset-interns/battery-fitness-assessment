/** The port of the test server. Another run can use another one at the same time: E2E_PORT=47400 npm run e2e */
export const PORT = Number(process.env.E2E_PORT || 47321);
