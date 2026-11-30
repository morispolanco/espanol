"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  PenTool,
  Search,
  Settings2,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { MODEL_OPTIONS } from "@/lib/models";
import {
  MANUAL_ESTILO_V14,
  REGISTER_PROFILES,
  RegisterKey,
  WritingCoordinates,
  WritingMode,
} from "@/lib/style-manual";
import { FALSE_COGNATES } from "@/lib/false-cognates";
import { analyzeSpanishStyle } from "@/lib/style-checker";
import {
  buildStandaloneHtmlDocument,
  extractCorrectedHtml,
  htmlToPlainText,
  renderEditorialHtml,
} from "@/lib/editorial-html";

const BEFORE_SIGNING_CHECKS = [
  "Prueba del intercambio: cambié mentalmente el tema u organización en el primer párrafo y la frase sigue siendo específica.",
  "Fuentes abiertas: toda cifra, cita y norma tiene su origen comprobado.",
  "Citas textuales intactas: respeté grafía, puntuación y comillas del autor citado.",
  "Honradez en primera persona: toda anécdota propia ocurrió; los casos ilustrativos están rotulados como hipótesis.",
  "Lectura en voz alta: leí los dos primeros y los dos últimos párrafos sin tropezar.",
];

export default function WritingStudio() {
  const [selectedModelId, setSelectedModelId] = useState<string>(MODEL_OPTIONS[2].id);
  const [useFreeTier, setUseFreeTier] = useState<boolean>(false);

  const [coordinates, setCoordinates] = useState<WritingCoordinates>({
    register: "columna",
    mode: "redactar",
    reader: "",
    treatment: "Usted de cortesía",
    variety: "Español de Guatemala (norma panhispánica)",
    decimalSeparator: ",",
    currencyFormat: "Q / USD con espacio (USD 45)",
    applyAuthorVoice: true,
    includeScopeDeclaration: true,
    topicPrompt: "",
    openingOrNotes: "",
  });

  const [outputText, setOutputText] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Paneles auxiliares
  const [activeTab, setActiveTab] = useState<"editor" | "manual" | "cognados">("editor");
  const [outputView, setOutputView] = useState<"rendered" | "edit">("rendered");
  const [cognateQuery, setCognateQuery] = useState<string>("");
  const [cognateCategory, setCognateCategory] = useState<"todos" | "general" | "juridico">("todos");
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  // Modal de ajustes de API opcionales
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [customApiKey, setCustomApiKey] = useState<string>("");
  const [customBaseUrl, setCustomBaseUrl] = useState<string>("");
  const [customModelOverride, setCustomModelOverride] = useState<string>("");

  const abortRef = useRef<AbortController | null>(null);

  const selectedModel = useMemo(
    () => MODEL_OPTIONS.find((m) => m.id === selectedModelId) ?? MODEL_OPTIONS[0],
    [selectedModelId]
  );

  const renderedOutputHtml = useMemo(
    () => renderEditorialHtml(outputText),
    [outputText]
  );

  const correctedOnlyHtml = useMemo(
    () => extractCorrectedHtml(renderedOutputHtml),
    [renderedOutputHtml]
  );

  const styleReport = useMemo(
    () =>
      analyzeSpanishStyle(
        htmlToPlainText(correctedOnlyHtml ?? renderedOutputHtml),
        coordinates.register
      ),
    [correctedOnlyHtml, renderedOutputHtml, coordinates.register]
  );

  const filteredCognates = useMemo(() => {
    const q = cognateQuery.trim().toLowerCase();
    return FALSE_COGNATES.filter((item) => {
      if (cognateCategory !== "todos" && item.category !== cognateCategory) return false;
      if (!q) return true;
      return (
        item.english.toLowerCase().includes(q) ||
        item.avoid.toLowerCase().includes(q) ||
        item.prefer.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q)
      );
    });
  }, [cognateQuery, cognateCategory]);

  async function handleGenerate() {
    if (!coordinates.topicPrompt.trim() && !coordinates.openingOrNotes.trim()) {
      setErrorMsg("Indica primero el tema, la tesis o tus notas para comenzar a redactar.");
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);
    setOutputText("");
    setActiveTab("editor");
    setOutputView("rendered");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/write", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          modelId: selectedModelId,
          useFreeTier,
          customApiKey: customApiKey.trim() || undefined,
          customBaseUrl: customBaseUrl.trim() || undefined,
          customModelOverride: customModelOverride.trim() || undefined,
          coordinates,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(
          data?.error || `No se pudo completar la redacción (código ${response.status}).`
        );
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("El servidor no devolvió un flujo de texto legible.");
      }

      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setOutputText((prev) => prev + chunk);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        // Detenido manualmente por el autor
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "Ocurrió un error al conectar con OpenRouter."
        );
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  }

  function handleStop() {
    abortRef.current?.abort();
    setIsGenerating(false);
  }

  async function handleCopy(onlyCorrected = false) {
    const htmlToCopy =
      onlyCorrected && correctedOnlyHtml ? correctedOnlyHtml : renderedOutputHtml;
    const plainToCopy = htmlToPlainText(htmlToCopy);
    if (!plainToCopy.trim()) return;
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([htmlToCopy], { type: "text/html" }),
            "text/plain": new Blob([plainToCopy], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plainToCopy);
      }
    } catch {
      await navigator.clipboard.writeText(plainToCopy);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleSendDraftToCorrect() {
    const sourcePlain = htmlToPlainText(correctedOnlyHtml ?? renderedOutputHtml);
    if (!sourcePlain.trim()) return;
    setCoordinates((c) => ({
      ...c,
      mode: "corregir",
      topicPrompt: sourcePlain,
    }));
  }

  function handleDownloadHtml() {
    if (!outputText.trim()) return;
    const fullHtml = buildStandaloneHtmlDocument(
      `Texto ${coordinates.register} · Manual de estilo de Moris Polanco`,
      renderedOutputHtml
    );
    const blob = new Blob([fullHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `texto-${coordinates.register}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Cabecera editorial */}
      <header className="border-b border-stone-200 bg-white/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-garnet text-white flex items-center justify-center shadow-sm">
              <PenTool className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-ink leading-tight">
                Taller de escritura en español
              </h1>
              <p className="text-xs text-stone-500">
                Manual de estilo de Moris Polanco · v1.4 · API OpenRouter
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <nav className="flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveTab("editor")}
                className={`px-3 py-1.5 rounded-md transition ${
                  activeTab === "editor"
                    ? "bg-white text-garnet shadow-sm"
                    : "text-stone-600 hover:text-ink"
                }`}
              >
                Mesa de escritura
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("manual")}
                className={`px-3 py-1.5 rounded-md transition ${
                  activeTab === "manual"
                    ? "bg-white text-garnet shadow-sm"
                    : "text-stone-600 hover:text-ink"
                }`}
              >
                Manual v1.4
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("cognados")}
                className={`px-3 py-1.5 rounded-md transition ${
                  activeTab === "cognados"
                    ? "bg-white text-garnet shadow-sm"
                    : "text-stone-600 hover:text-ink"
                }`}
              >
                Falsos cognados ({FALSE_COGNATES.length})
              </button>
            </nav>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700 hover:border-garnet/40 hover:text-garnet transition"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Ajustes de API
            </button>
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "editor" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Columna izquierda: modelos y coordenadas */}
            <aside className="lg:col-span-4 space-y-5">
              {/* Selector de modelos */}
              <section className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-serif text-base font-semibold text-ink">
                    Modelo de lenguaje
                  </h2>
                  <label className="inline-flex items-center gap-1.5 text-xs text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useFreeTier}
                      onChange={(e) => setUseFreeTier(e.target.checked)}
                      className="rounded border-stone-300 text-garnet focus:ring-garnet"
                    />
                    Variante <code>:free</code>
                  </label>
                </div>

                <div className="space-y-2.5">
                  {MODEL_OPTIONS.map((model) => {
                    const active = model.id === selectedModelId;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => setSelectedModelId(model.id)}
                        className={`w-full text-left p-3 rounded-lg border transition ${
                          active
                            ? "border-garnet bg-garnet-light/50 ring-1 ring-garnet/20"
                            : "border-stone-200 hover:border-stone-300 bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-sm text-ink">{model.name}</span>
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 shrink-0">
                            {model.size}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          {model.family} · {model.params} · {model.license}
                        </p>
                        <p className="text-xs text-stone-700 mt-1.5 leading-snug">
                          {model.summary}
                        </p>
                        {!model.supportsOpenRouterDirectly && (
                          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-2">
                            Requiere <code>ALIA_API_BASE_URL</code> o proveedor propio si no aparece en OpenRouter.
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Coordenadas previas (Sección 2 del manual) */}
              <section className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm space-y-3.5">
                <h2 className="font-serif text-base font-semibold text-ink">
                  Decisiones previas antes de escribir
                </h2>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Modo de escritura
                  </label>
                  <select
                    value={coordinates.mode}
                    onChange={(e) =>
                      setCoordinates((c) => ({ ...c, mode: e.target.value as WritingMode }))
                    }
                    className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm focus:border-garnet focus:outline-none"
                  >
                    <option value="redactar">Redactar borrador completo</option>
                    <option value="continuar">Continuar mi primer párrafo</option>
                    <option value="esquema">Esquema argumentativo + borrador</option>
                    <option value="reescribir">Convertir mis notas en prosa cuidada</option>
                    <option value="corregir">Corregir texto señalando las faltas</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Género y registro
                  </label>
                  <select
                    value={coordinates.register}
                    onChange={(e) =>
                      setCoordinates((c) => ({
                        ...c,
                        register: e.target.value as RegisterKey,
                      }))
                    }
                    className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm focus:border-garnet focus:outline-none"
                  >
                    {REGISTER_PROFILES.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Lector y acción esperada
                  </label>
                  <input
                    type="text"
                    value={coordinates.reader}
                    onChange={(e) =>
                      setCoordinates((c) => ({ ...c, reader: e.target.value }))
                    }
                    placeholder="Ej.: lectores de prensa; comprender la distinción central"
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm focus:border-garnet focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Tratamiento
                    </label>
                    <select
                      value={coordinates.treatment}
                      onChange={(e) =>
                        setCoordinates((c) => ({ ...c, treatment: e.target.value }))
                      }
                      className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs focus:border-garnet focus:outline-none"
                    >
                      <option>Usted de cortesía</option>
                      <option>Tú</option>
                      <option>Vos</option>
                      <option>Impersonal / Nosotros</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Separador decimal
                    </label>
                    <select
                      value={coordinates.decimalSeparator}
                      onChange={(e) =>
                        setCoordinates((c) => ({
                          ...c,
                          decimalSeparator: e.target.value as "," | ".",
                        }))
                      }
                      className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs focus:border-garnet focus:outline-none"
                    >
                      <option value=",">Coma (12,5)</option>
                      <option value=".">Punto (12.5)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Variedad del español
                  </label>
                  <input
                    type="text"
                    value={coordinates.variety}
                    onChange={(e) =>
                      setCoordinates((c) => ({ ...c, variety: e.target.value }))
                    }
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs focus:border-garnet focus:outline-none"
                  />
                </div>

                <div className="space-y-2 pt-1 border-t border-stone-100">
                  <label className="flex items-start gap-2 text-xs text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={coordinates.applyAuthorVoice}
                      onChange={(e) =>
                        setCoordinates((c) => ({
                          ...c,
                          applyAuthorVoice: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded border-stone-300 text-garnet focus:ring-garnet"
                    />
                    <span>
                      Aplicar huella estilística de Moris Polanco (deslinde «no X, sino Y»,
                      «suponer», «honradez», «pero», punto y coma vivo).
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-xs text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={coordinates.includeScopeDeclaration}
                      onChange={(e) =>
                        setCoordinates((c) => ({
                          ...c,
                          includeScopeDeclaration: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded border-stone-300 text-garnet focus:ring-garnet"
                    />
                    <span>Declarar alcance y no-alcance desde el principio.</span>
                  </label>
                </div>
              </section>
            </aside>

            {/* Columna derecha: mesa de escritura, borrador y auditoría en vivo */}
            <section className="lg:col-span-8 space-y-5">
              {/* Entrada del autor */}
              <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm space-y-4">
                <div>
                  <label className="block font-serif text-base font-semibold text-ink mb-1.5">
                    {coordinates.mode === "corregir"
                      ? "Texto para corregir y señalar faltas"
                      : "¿Qué quieres escribir?"}
                  </label>
                  <textarea
                    rows={coordinates.mode === "corregir" ? 6 : 3}
                    value={coordinates.topicPrompt}
                    onChange={(e) =>
                      setCoordinates((c) => ({ ...c, topicPrompt: e.target.value }))
                    }
                    placeholder={
                      coordinates.mode === "corregir"
                        ? "Pega aquí el texto que deseas corregir según el manual v1.4..."
                        : "Describe tu tesis, propósito, hechos verificados y extensión aproximada..."
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm leading-relaxed focus:border-garnet focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    {coordinates.mode === "corregir"
                      ? "Indicaciones adicionales para la corrección (opcional)"
                      : "Arranque propio, alcance («qué incluye y qué no incluye») o notas base (opcional)"}
                  </label>
                  <textarea
                    rows={3}
                    value={coordinates.openingOrNotes}
                    onChange={(e) =>
                      setCoordinates((c) => ({ ...c, openingOrNotes: e.target.value }))
                    }
                    placeholder="En textos importantes, redacta aquí tu primer párrafo o pega tus apuntes..."
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm leading-relaxed focus:border-garnet focus:outline-none"
                  />
                </div>

                {errorMsg && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-stone-500">
                    Modelo activo: <strong className="text-ink">{selectedModel.name}</strong>
                    {useFreeTier && selectedModel.freeId ? " (nivel gratuito)" : ""}
                  </p>
                  <div className="flex items-center gap-2">
                    {isGenerating ? (
                      <button
                        type="button"
                        onClick={handleStop}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-800 text-white text-sm font-medium hover:bg-stone-900 transition"
                      >
                        <Square className="h-3.5 w-3.5" />
                        Detener
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleGenerate}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-garnet text-white text-sm font-medium hover:bg-garnet-dark transition shadow-sm"
                      >
                        <Sparkles className="h-4 w-4" />
                        {coordinates.mode === "corregir"
                          ? "Corregir y señalar faltas"
                          : "Redactar con el manual"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Borrador generado (editable por el autor) */}
              <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                  <div>
                    <h2 className="font-serif text-base font-semibold text-ink">
                      Borrador en curso
                    </h2>
                    <p className="text-xs text-stone-500">
                      Puedes editar directamente el texto: el verificador local analiza tus cambios al instante.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {correctedOnlyHtml && (
                      <button
                        type="button"
                        onClick={() => handleCopy(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-garnet/30 bg-garnet-light/60 text-xs font-medium text-garnet hover:bg-garnet-light"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar solo corregido
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSendDraftToCorrect}
                      disabled={!outputText.trim() || isGenerating}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-garnet" />
                      Corregir y señalar faltas
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(false)}
                      disabled={!outputText.trim()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copiado" : "Copiar"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadHtml}
                      disabled={!outputText.trim()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar .html
                    </button>
                  </div>
                </div>

                {/* Conmutador Vista editorial (HTML) / Editar texto */}
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setOutputView("rendered")}
                      className={`px-3 py-1 rounded-md transition ${
                        outputView === "rendered"
                          ? "bg-white text-garnet shadow-sm"
                          : "text-stone-600 hover:text-ink"
                      }`}
                    >
                      Vista editorial (HTML)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputView("edit")}
                      className={`px-3 py-1 rounded-md transition ${
                        outputView === "edit"
                          ? "bg-white text-garnet shadow-sm"
                          : "text-stone-600 hover:text-ink"
                      }`}
                    >
                      Código HTML
                    </button>
                  </div>
                  {isGenerating && (
                    <span className="text-xs text-garnet animate-pulse">
                      Componiendo HTML editorial en vivo…
                    </span>
                  )}
                </div>

                {outputView === "rendered" ? (
                  <div className="min-h-[340px] rounded-xl border border-stone-200 bg-[#FFFEFC] px-6 sm:px-8 py-6 shadow-inner">
                    {renderedOutputHtml.trim() ? (
                      <article
                        className="editorial-prose focus:outline-none"
                        contentEditable={!isGenerating}
                        suppressContentEditableWarning
                        onBlur={(e) => setOutputText(e.currentTarget.innerHTML)}
                        dangerouslySetInnerHTML={{ __html: renderedOutputHtml }}
                      />
                    ) : (
                      <div className="h-[290px] flex flex-col items-center justify-center text-center text-stone-400 px-6">
                        <PenTool className="h-7 w-7 mb-2.5 opacity-40" />
                        <p className="font-serif text-base text-stone-500">
                          Aquí aparecerá tu borrador en HTML editorial elegante.
                        </p>
                        <p className="text-xs text-stone-400 mt-1">
                          Cuando termine de generarse, podrás editarlo directamente sobre esta misma vista.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <textarea
                    rows={14}
                    value={renderedOutputHtml}
                    onChange={(e) => setOutputText(e.target.value)}
                    placeholder="<p>Aquí puedes inspeccionar o editar directamente el código HTML del borrador.</p>"
                    className="w-full rounded-lg border border-stone-200 bg-ivory/40 px-4 py-3 font-mono text-xs leading-6 text-ink focus:border-garnet focus:bg-white focus:outline-none"
                  />
                )}

                {/* Métricas y alertas en vivo */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div className="rounded-lg bg-parchment/70 px-3 py-2">
                    <p className="text-[11px] text-stone-500">Palabras</p>
                    <p className="text-base font-semibold text-ink">{styleReport.words}</p>
                  </div>
                  <div className="rounded-lg bg-parchment/70 px-3 py-2">
                    <p className="text-[11px] text-stone-500">Media palabras / frase</p>
                    <p className="text-base font-semibold text-ink">
                      {styleReport.avgWordsPerSentence}
                    </p>
                  </div>
                  <div className="rounded-lg bg-parchment/70 px-3 py-2">
                    <p className="text-[11px] text-stone-500">Frases de 40+ palabras</p>
                    <p className="text-base font-semibold text-ink">
                      {styleReport.longSentencesCount}
                    </p>
                  </div>
                  <div className="rounded-lg bg-parchment/70 px-3 py-2">
                    <p className="text-[11px] text-stone-500">Puntos y coma (;)</p>
                    <p className="text-base font-semibold text-ink">
                      {styleReport.semicolonCount}
                    </p>
                  </div>
                </div>

                {styleReport.words > 0 && (
                  <div className="pt-2 space-y-2">
                    <p className="text-xs text-stone-600">
                      Referencia del género: <strong>{styleReport.targetRangeLabel}</strong>.
                    </p>
                    {styleReport.alerts.length === 0 ? (
                      <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          Sin alertas automáticas de prosa de plástico, calcos ni fórmulas ajenas a la voz.
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {styleReport.alerts.map((alert) => (
                          <div
                            key={alert.id}
                            className={`rounded-lg border px-3 py-2 text-xs ${
                              alert.severity === "error"
                                ? "bg-red-50 border-red-200 text-red-900"
                                : alert.severity === "voz"
                                ? "bg-amber-50 border-amber-200 text-amber-950"
                                : "bg-stone-50 border-stone-200 text-stone-800"
                            }`}
                          >
                            <div className="font-medium">
                              {alert.rule}: <span className="underline">{alert.match}</span>
                            </div>
                            <div className="mt-0.5 opacity-90">{alert.suggestion}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Comprobación antes de firmar (Sección 9) */}
              <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm">
                <h3 className="font-serif text-base font-semibold text-ink mb-2.5 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-garnet" />
                  Comprobación personal antes de firmar (sección 9)
                </h3>
                <ul className="space-y-2">
                  {BEFORE_SIGNING_CHECKS.map((label, index) => (
                    <li key={index}>
                      <label className="flex items-start gap-2.5 text-xs text-stone-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(checkedItems[index])}
                          onChange={(e) =>
                            setCheckedItems((prev) => ({
                              ...prev,
                              [index]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 rounded border-stone-300 text-garnet focus:ring-garnet"
                        />
                        <span className={checkedItems[index] ? "line-through text-stone-400" : ""}>
                          {label}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        )}

        {activeTab === "manual" && (
          <div className="bg-white rounded-xl border border-stone-200 p-6 sm:p-8 shadow-sm max-w-4xl mx-auto">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-stone-200">
              <BookOpen className="h-5 w-5 text-garnet" />
              <h2 className="font-serif text-xl font-semibold text-ink">
                Manual de estilo para la escritura de textos en español (v1.4)
              </h2>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-stone-800">
              {MANUAL_ESTILO_V14}
            </pre>
          </div>
        )}

        {activeTab === "cognados" && (
          <div className="bg-white rounded-xl border border-stone-200 p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink">
                  Repertorio rápido de falsos cognados
                </h2>
                <p className="text-xs text-stone-500">
                  Basado en Luisa Fernanda Lassaque (2006), armonizado con el DPD y el DLE (2026).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={cognateQuery}
                    onChange={(e) => setCognateQuery(e.target.value)}
                    placeholder="Buscar en inglés o español..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs focus:border-garnet focus:outline-none w-56"
                  />
                </div>
                <select
                  value={cognateCategory}
                  onChange={(e) =>
                    setCognateCategory(e.target.value as "todos" | "general" | "juridico")
                  }
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs focus:border-garnet focus:outline-none"
                >
                  <option value="todos">Todos los ámbitos</option>
                  <option value="general">Uso general y académico</option>
                  <option value="juridico">Jurídico y financiero</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-parchment/70 text-stone-700">
                    <th className="py-2 px-3 font-semibold">Inglés</th>
                    <th className="py-2 px-3 font-semibold">Evita escribir</th>
                    <th className="py-2 px-3 font-semibold">Escribe mejor</th>
                    <th className="py-2 px-3 font-semibold">Nota / ámbito</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredCognates.map((item, idx) => (
                    <tr key={`${item.english}-${idx}`} className="hover:bg-ivory/70">
                      <td className="py-2 px-3 italic font-medium text-ink">{item.english}</td>
                      <td className="py-2 px-3 text-red-700">{item.avoid}</td>
                      <td className="py-2 px-3 text-emerald-900 font-medium">{item.prefer}</td>
                      <td className="py-2 px-3 text-stone-500">{item.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Modal de ajustes de API */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-stone-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Ajustes opcionales de API
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="text-stone-400 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              En producción, la aplicación usa la variable de entorno{" "}
              <code>OPENROUTER_API_KEY</code> configurada en Vercel. Usa estos campos solo si
              deseas probar otra clave temporal o conectar un servidor dedicado para{" "}
              <strong>ALIA 40B Instruct (2606)</strong>.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Clave API temporal (opcional)
                </label>
                <input
                  type="password"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs focus:border-garnet focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  URL base OpenAI-compatible (opcional, útil para ALIA 40B)
                </label>
                <input
                  type="url"
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder="https://tu-servidor-vllm/v1"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs focus:border-garnet focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Identificador de modelo personalizado (opcional)
                </label>
                <input
                  type="text"
                  value={customModelOverride}
                  onChange={(e) => setCustomModelOverride(e.target.value)}
                  placeholder="Ej.: google/gemma-4-31b-it"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs focus:border-garnet focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCustomApiKey("");
                  setCustomBaseUrl("");
                  setCustomModelOverride("");
                }}
                className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs text-stone-600 hover:bg-stone-50"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="px-4 py-1.5 rounded-lg bg-garnet text-white text-xs font-medium hover:bg-garnet-dark"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
