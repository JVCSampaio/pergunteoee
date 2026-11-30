import { expect, test } from "@playwright/test";

test("a demo no navegador dá o mesmo SQL, as mesmas linhas e o mesmo gráfico que o Python", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("OEE da planta")).toBeVisible({
    timeout: 60_000,
  });
  const mismatches = await page.evaluate(async () => {
    const data = await fetch("demo/demo.json").then((r) => r.json());
    const demo = (window as unknown as Record<string, any>)["pergunteoeeDemo"];
    const close = (a: unknown, b: unknown) =>
      typeof a === "number" && typeof b === "number"
        ? Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b))
        : a === b;
    const out: string[] = [];
    for (const c of data.cases) {
      const sql = demo.sqlFor(c.question);
      if (sql !== c.sql) {
        out.push(`${c.question}: SQL diferente`);
        continue;
      }
      if (!c.table) continue;
      const table = await demo.duck.query(sql);
      if (JSON.stringify(table.columns) !== JSON.stringify(c.table.columns)) {
        out.push(
          `${c.question}: colunas ${table.columns} != ${c.table.columns}`,
        );
        continue;
      }
      const same =
        table.rows.length === c.table.rows.length &&
        table.rows.every((row: unknown[], i: number) =>
          row.every((v, j) => close(v, c.table.rows[i][j])),
        );
      if (!same)
        out.push(
          `${c.question}: linhas diferentes (${JSON.stringify(table.rows[0])} vs ${JSON.stringify(c.table.rows[0])})`,
        );
      const spec = demo.chartSpec(table);
      const want = c.chart;
      const pick = (s: any) =>
        s ? [s.kind, s.x, s.measures.join(","), s.ratio] : null;
      if (JSON.stringify(pick(spec)) !== JSON.stringify(pick(want))) {
        out.push(
          `${c.question}: gráfico ${JSON.stringify(pick(spec))} vs ${JSON.stringify(pick(want))}`,
        );
      }
    }
    return { out, total: data.cases.length };
  });
  expect(mismatches.out).toEqual([]);
  expect(mismatches.total).toBeGreaterThan(30);
});

test("demo: pergunta, recusa e detalhe sem servidor", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("OEE da planta")).toBeVisible({
    timeout: 60_000,
  });
  await page
    .getByRole("button", {
      name: "Quais motivos de parada somaram mais minutos?",
    })
    .click();
  await expect(page.getByText("DuckDB no seu navegador")).toBeVisible();
  await expect(
    page.locator(".answer table.data tbody tr").first(),
  ).toBeVisible();
  await page
    .getByLabel("Pergunta", { exact: true })
    .fill("Quem ganhou o jogo de ontem?");
  await page.getByRole("button", { name: "Perguntar" }).click();
  await expect(
    page.getByRole("heading", { name: "Isso a base de produção não responde" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Abrir o detalhe da L2/ }).click();
  await expect(
    page.getByRole("dialog", { name: /L2/ }).getByText("Produtos"),
  ).toBeVisible();
});
