import { expect, test } from "@playwright/test";

const SHOTS = "../docs";

test.use({ viewport: { width: 1280, height: 800 } });

test("planta, pergunta com SQL validado e detalhe da linha", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("OEE da planta")).toBeVisible();
  await expect(page.locator(".line-card")).toHaveCount(4);
  await expect(page.getByText("Dados sintéticos")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/web-planta.png` });

  await page
    .getByRole("button", {
      name: "Como ficam disponibilidade, performance e qualidade por linha?",
    })
    .click();
  const answer = page.getByRole("article", { name: /Resposta/ });
  await expect(
    answer.getByText("1 SELECT validado, somente leitura"),
  ).toBeVisible();
  await expect(answer.locator("table.data tbody tr")).toHaveCount(4);
  await expect(answer.getByText("Menor performance")).toBeVisible();
  await expect(answer.locator(".chart svg")).toBeVisible();
  await answer.getByText("SQL executado").click();
  await expect(answer.locator("pre")).toContainText("FROM vw_oee");
  // Frame the answer below the sticky header, which an element screenshot would overlap.
  await page.evaluate(() => {
    const top = document.querySelector(".answer")!.getBoundingClientRect().top;
    window.scrollBy(0, top - 84);
  });
  const box = (await answer.boundingBox())!;
  await page.screenshot({
    path: `${SHOTS}/web-resposta.png`,
    clip: {
      x: box.x - 8,
      y: box.y - 8,
      width: box.width + 16,
      height: Math.min(box.height + 16, 720),
    },
  });

  await page
    .getByLabel("Pergunta", { exact: true })
    .fill("qual o salário do operador?");
  await page.getByRole("button", { name: "Perguntar" }).click();
  await expect(
    page.getByRole("heading", { name: "Isso a base de produção não responde" }),
  ).toBeVisible();

  await page.getByRole("button", { name: /Abrir o detalhe da L4/ }).click();
  const drawer = page.getByRole("dialog", { name: /L4/ });
  await expect(drawer.getByText("Paradas não planejadas")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Fechar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
});

test("sem rolagem lateral no celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".line-card").first()).toBeVisible();
  await page
    .getByRole("button", { name: "Qual é o OEE médio de cada linha?" })
    .click();
  await expect(page.locator(".answer .chart svg")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({ path: `${SHOTS}/web-celular.png`, fullPage: true });
});
