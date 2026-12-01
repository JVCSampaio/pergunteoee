import { Injectable, signal } from "@angular/core";
import { environment } from "../environments/environment";
import { DemoBackend, HttpBackend } from "./backend";
import type { Answer, Backend, LineDetail, Overview } from "./types";

@Injectable({ providedIn: "root" })
export class Store {
  readonly backend: Backend = environment.demo
    ? new DemoBackend("demo/")
    : new HttpBackend();
  readonly overview = signal<Overview | null>(null);
  readonly question = signal("");
  readonly answer = signal<Answer | null>(null);
  readonly busy = signal(false);
  readonly error = signal("");
  readonly line = signal<LineDetail | null>(null);
  readonly lineName = signal("");

  async start() {
    try {
      this.overview.set(await this.backend.overview());
    } catch (e) {
      this.fail(e);
    }
  }

  private fail(e: unknown) {
    const offline = e instanceof TypeError || !navigator.onLine;
    this.error.set(
      offline
        ? "Não foi possível carregar a base. Confira a conexão e recarregue a página."
        : e instanceof Error
          ? e.message
          : "Algo deu errado. Tente de novo.",
    );
  }

  async ask(question = this.question()) {
    const text = question.trim();
    if (text.length < 3) return;
    this.question.set(text);
    this.busy.set(true);
    this.error.set("");
    try {
      this.answer.set(await this.backend.ask(text));
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy.set(false);
    }
  }

  async openLine(linha: string, nome: string) {
    try {
      this.lineName.set(nome);
      this.line.set(await this.backend.line(linha));
    } catch (e) {
      this.fail(e);
    }
  }
}
