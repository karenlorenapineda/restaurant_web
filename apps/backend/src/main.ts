import { trustedProxyHops } from "./auth/rate-limit/client-origin";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import cookieParser from "cookie-parser";

import { AppModule } from "./app.module";
import { readFileSync } from "node:fs";

async function startServer() {
  const certificate = process.env.BACKEND_TLS_CERT;
  const privateKey = process.env.BACKEND_TLS_KEY;
  if (Boolean(certificate) !== Boolean(privateKey)) {
    throw new Error("BACKEND_TLS_CERT and BACKEND_TLS_KEY must be configured together");
  }
  const app = await NestFactory.create(AppModule, {
    ...(certificate && privateKey
      ? { httpsOptions: { cert: readFileSync(certificate), key: readFileSync(privateKey) } }
      : {}),
  });

  app
    .getHttpAdapter()
    .getInstance()
    .set("trust proxy", trustedProxyHops(process.env.AUTH_TRUST_PROXY_HOPS));
  app.setGlobalPrefix("api");
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      forbidNonWhitelisted: true,
      transform: true,
      whitelist: true,
    }),
  );
  app.enableShutdownHooks();

  const port = Number.parseInt(process.env.PORT ?? "3000", 10);
  await app.listen(port, "0.0.0.0");
}

void startServer();
