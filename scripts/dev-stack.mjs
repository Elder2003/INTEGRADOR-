import { createGatewayServer } from "../services/gateway/src/server.ts";

const PORT = Number(process.env.GATEWAY_PORT ?? 4000);
const server = createGatewayServer();
server.listen(PORT, () => {
  console.log("==============================================================");
  console.log("  NextLab v2 — Stack Microservicios (UNIFRANZ Cochabamba)");
  console.log(`  API Gateway: http://localhost:${PORT}/api/v1/health`);
  console.log("  Servicios: gateway · identity · academic · submissions");
  console.log("             integrity · appeals · ai · insights");
  console.log("==============================================================");
});
