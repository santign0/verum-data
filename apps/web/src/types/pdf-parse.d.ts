// @types/pdf-parse solo declara el entrypoint "pdf-parse"; importamos el subpath
// interno (evita el código de debug de su index). Reusamos la misma firma.
declare module "pdf-parse/lib/pdf-parse.js" {
  import pdf from "pdf-parse";
  export default pdf;
}
