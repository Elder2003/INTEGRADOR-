import { AfterAll, BeforeAll } from "@cucumber/cucumber";
import { createGatewayServer } from "../../services/gateway/src/server.ts";
import { sharedServerState } from "./world.ts";

BeforeAll(async () => {
  const server = createGatewayServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 4000;
  sharedServerState.server = server;
  sharedServerState.baseUrl = `http://127.0.0.1:${port}`;
});

AfterAll(async () => {
  if (sharedServerState.server) {
    await new Promise<void>((resolve) => sharedServerState.server!.close(() => resolve()));
    sharedServerState.server = null;
  }
});
