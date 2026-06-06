import { test, expect } from "@playwright/test";
import { resolve } from "node:path";

const BALANCE_PDF = resolve(__dirname, "../../../fixtures/balance-ejemplo.pdf");

test("flujo crítico: landing → upload de balance → partidas extraídas", async ({ page }) => {
  // Landing
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("PyME");

  // CTA hacia la simulación
  await page.getByRole("link", { name: /Iniciar simulación/ }).click();
  await expect(page).toHaveURL(/\/simulacion/);

  // Subir el balance de ejemplo (el input está oculto detrás del dropzone)
  await page.locator('input[type="file"]').setInputFiles(BALANCE_PDF);

  // Las partidas extraídas aparecen (la ingesta no requiere Bedrock)
  await expect(page.getByText("Partidas extraídas")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("field-sales")).toHaveValue("820"); // ventas
  await expect(page.getByTestId("field-assets_total")).toHaveValue("565"); // total activo
});
