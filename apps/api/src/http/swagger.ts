import { resolve } from "node:path";
import { Router } from "express";

const swaggerUiAssets = "https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0";
const openApiPath = resolve(__dirname, "../../../../docs/openapi.yaml");

export const swaggerRouter = Router();

swaggerRouter.get("/openapi.yaml", (_request, response, next) => {
  response.type("application/yaml").sendFile(openApiPath, (error) => {
    if (error) next(error);
  });
});

swaggerRouter.get("/docs", (_request, response) => {
  response.type("html").send(`<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Trilha API | Swagger UI</title>
    <link rel="stylesheet" href="${swaggerUiAssets}/swagger-ui.css">
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="${swaggerUiAssets}/swagger-ui-bundle.js"></script>
    <script>
      SwaggerUIBundle({
        dom_id: "#swagger-ui",
        url: "/openapi.yaml",
        validatorUrl: null
      });
    </script>
  </body>
</html>`);
});
