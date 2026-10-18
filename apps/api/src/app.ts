import express, { type Express } from "express";
import cors from "cors";
import { config } from "./config.js";
import { requestId } from "./middleware/requestId.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { buildApiRouter } from "./routes/index.js";
import type { Store } from "./store/store.js";

export function createApp(store: Store): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || config.appOrigins.includes(origin)) callback(null, true);
        else callback(null, config.appOrigins[0]);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(requestId);

  app.use("/api/v1", buildApiRouter(store));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
