import { describe, expect, it, vi } from "vitest";
import {
  fetchPendingFile,
  getPendingConfig,
  isAllowedPendingPath,
  listPendingFiles,
  suggestAccountId,
} from "./pendingMovements";

const config = { repo: "dueno/movimientos", token: "tok", basePath: "pendientes" };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("getPendingConfig", () => {
  it("sin repo o sin token, la bandeja queda apagada", () => {
    expect(getPendingConfig({})).toBeNull();
    expect(getPendingConfig({ MOVIMIENTOS_REPO: "a/b" })).toBeNull();
    expect(getPendingConfig({ MOVIMIENTOS_GITHUB_TOKEN: "x" })).toBeNull();
  });

  it("rechaza un repo con formato raro", () => {
    expect(getPendingConfig({ MOVIMIENTOS_REPO: "a/b/c", MOVIMIENTOS_GITHUB_TOKEN: "x" })).toBeNull();
    expect(getPendingConfig({ MOVIMIENTOS_REPO: "../x", MOVIMIENTOS_GITHUB_TOKEN: "x" })).toBeNull();
  });

  it("usa la carpeta pendientes por defecto y limpia barras", () => {
    expect(getPendingConfig({ MOVIMIENTOS_REPO: "a/b", MOVIMIENTOS_GITHUB_TOKEN: "x" })?.basePath).toBe("pendientes");
    expect(
      getPendingConfig({ MOVIMIENTOS_REPO: "a/b", MOVIMIENTOS_GITHUB_TOKEN: "x", MOVIMIENTOS_PATH: "/entrada/" })?.basePath,
    ).toBe("entrada");
  });
});

describe("isAllowedPendingPath", () => {
  it("acepta CSV dentro de la carpeta, también en subcarpetas", () => {
    expect(isAllowedPendingPath("pendientes/ibkr.csv", "pendientes")).toBe(true);
    expect(isAllowedPendingPath("pendientes/local/oct.CSV", "pendientes")).toBe(true);
  });

  it("rechaza rutas fuera de la carpeta, con .. o que no son CSV", () => {
    expect(isAllowedPendingPath("otros/ibkr.csv", "pendientes")).toBe(false);
    expect(isAllowedPendingPath("pendientes/../secreto.csv", "pendientes")).toBe(false);
    expect(isAllowedPendingPath("pendientes/notas.txt", "pendientes")).toBe(false);
    expect(isAllowedPendingPath("pendientes//a.csv", "pendientes")).toBe(false);
    expect(isAllowedPendingPath("pendientesX/a.csv", "pendientes")).toBe(false);
  });
});

describe("listPendingFiles", () => {
  it("devuelve solo los CSV de la carpeta, ordenados, y manda el token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        tree: [
          { path: "README.md", type: "blob", sha: "a".repeat(40), size: 10 },
          { path: "pendientes", type: "tree", sha: "b".repeat(40) },
          { path: "pendientes/local-dic.csv", type: "blob", sha: "c".repeat(40), size: 300 },
          { path: "pendientes/cripto/dic.csv", type: "blob", sha: "d".repeat(40), size: 50 },
          { path: "pendientes/nota.txt", type: "blob", sha: "e".repeat(40), size: 5 },
        ],
      }),
    );
    const files = await listPendingFiles(config, fetchMock);
    expect(files.map((f) => f.path)).toEqual(["pendientes/cripto/dic.csv", "pendientes/local-dic.csv"]);
    expect(files[1]).toMatchObject({ name: "local-dic.csv", sha: "c".repeat(40), size: 300 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.github.com/repos/dueno/movimientos/git/trees/HEAD?recursive=1");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("un repositorio vacío no es un error", async () => {
    expect(await listPendingFiles(config, vi.fn().mockResolvedValue(jsonResponse({}, 409)))).toEqual([]);
  });

  it("explica en palabras simples un token rechazado", async () => {
    await expect(listPendingFiles(config, vi.fn().mockResolvedValue(jsonResponse({}, 401)))).rejects.toThrow(/token/);
  });
});

describe("fetchPendingFile", () => {
  const csv = "type,date,ticker,quantity,price,currency,amount,commission,notes\nDEPOSIT,2024-03-01,,,,USD,250,,Depósito de prueba\n";

  it("decodifica el contenido y devuelve el sha", async () => {
    const encoded = Buffer.from(csv, "utf8").toString("base64").replace(/(.{60})/g, "$1\n");
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ type: "file", sha: "f".repeat(40), size: csv.length, encoding: "base64", content: encoded }),
    );
    const file = await fetchPendingFile(config, "pendientes/cuenta dic.csv", fetchMock);
    expect(file).toEqual({ path: "pendientes/cuenta dic.csv", sha: "f".repeat(40), csv });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.github.com/repos/dueno/movimientos/contents/pendientes/cuenta%20dic.csv");
  });

  it("no pide a GitHub rutas fuera de la carpeta", async () => {
    const fetchMock = vi.fn();
    await expect(fetchPendingFile(config, "pendientes/../x.csv", fetchMock)).rejects.toThrow(/no permitida/);
    await expect(fetchPendingFile(config, ".github/workflows/x.csv", fetchMock)).rejects.toThrow(/no permitida/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rechaza archivos demasiado grandes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ type: "file", sha: "f".repeat(40), size: 2_000_000, encoding: "none", content: "" }),
    );
    await expect(fetchPendingFile(config, "pendientes/a.csv", fetchMock)).rejects.toThrow(/grande/);
  });
});

describe("suggestAccountId", () => {
  const accounts = [
    { id: "1", name: "Interactive Brokers", broker: "IBKR" },
    { id: "2", name: "Bróker Local", broker: "Valores Andinos" },
    { id: "3", name: "Acme Invest", broker: null },
    { id: "4", name: "Cripto", broker: null },
  ];

  it("usa la subcarpeta si existe", () => {
    expect(suggestAccountId("pendientes/ibkr/oct.csv", "pendientes", accounts)).toBe("1");
  });

  it("si no, usa la primera palabra del nombre del archivo", () => {
    expect(suggestAccountId("pendientes/valores-oct.csv", "pendientes", accounts)).toBe("2");
    expect(suggestAccountId("pendientes/Cripto_dic.csv", "pendientes", accounts)).toBe("4");
  });

  it("no adivina cuando no hay una coincidencia única", () => {
    expect(suggestAccountId("pendientes/varios.csv", "pendientes", accounts)).toBeNull();
    expect(suggestAccountId("pendientes/a.csv", "pendientes", accounts)).toBeNull();
  });
});
