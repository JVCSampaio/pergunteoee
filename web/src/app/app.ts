import { Component, OnInit, inject } from "@angular/core";
import { Icon, Mark } from "./art";
import { Ask } from "./ask";
import { LineDrawer, Plant } from "./plant";
import { Store } from "./state";

@Component({
  selector: "app-root",
  standalone: true,
  imports: [Icon, Mark, Ask, Plant, LineDrawer],
  template: `
    <header class="top">
      <a class="brand" href="./">
        <oee-mark />
        <span class="brand-name">PergunteOEE</span>
      </a>
      <span class="brand-scope"
        ><strong>Planta de panificação</strong>4 linhas · 1º trimestre de
        2026</span
      >
      <div class="top-right">
        @if (store.overview(); as o) {
          <span
            class="badge badge-note"
            title="Base gerada com semente fixa; nenhum número veio de uma fábrica"
          >
            <oee-icon name="database" />Dados
            {{ o.origem === "SYNTHETIC" ? "sintéticos" : o.origem }}
          </span>
          <span class="badge">
            <oee-icon name="sparkles" />{{
              o.provedor === "mock"
                ? "Sem modelo de IA"
                : "Modelo: " + o.provedor
            }}
          </span>
        }
        <a
          class="sibling"
          href="https://jvcsampaio.github.io/opsatlas/"
          target="_blank"
          rel="noopener"
        >
          OpsAtlas, os POPs da linha <oee-icon name="arrow-up-right" />
        </a>
      </div>
    </header>

    <main class="page">
      @if (store.error()) {
        <p class="error" role="alert">{{ store.error() }}</p>
      }
      <oee-ask />
      @if (store.overview()) {
        <oee-plant />
      } @else if (!store.error()) {
        <div class="loading" role="status">
          <oee-mark />
          {{
            demo
              ? "Abrindo o DuckDB no seu navegador e carregando a base."
              : "Carregando a base."
          }}
        </div>
      }
    </main>

    <footer class="foot">
      <span>
        Base sintética com semente fixa. Nenhum número saiu de uma fábrica.
        @if (demo) {
          Nesta demonstração, o SQL vem de regras fixas e roda no seu navegador;
          na versão completa, cada consulta passa pelo validador sqlglot.
        }
      </span>
      <a
        href="https://github.com/JVCSampaio/pergunteoee"
        target="_blank"
        rel="noopener"
        >Código no GitHub</a
      >
    </footer>

    <oee-line-drawer />
  `,
})
export class App implements OnInit {
  store = inject(Store);
  demo = this.store.backend.demo;

  ngOnInit() {
    void this.store.start();
  }
}
