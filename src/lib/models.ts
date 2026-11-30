export interface ModelOption {
  id: string;
  freeId?: string;
  name: string;
  family: string;
  params: string;
  license: string;
  size: string;
  deployment: string;
  summary: string;
  hardwareNote: string;
  defaultTemperature: number;
  supportsOpenRouterDirectly: boolean;
  providerUrl: string;
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: "google/gemma-4-26b-a4b-it",
    freeId: "google/gemma-4-26b-a4b-it:free",
    name: "Gemma 4 26B A4B (MoE)",
    family: "Gemma",
    params: "26B (4B activos)",
    license: "Apache 2.0",
    size: "16,5 GB",
    deployment: "API / Servidor",
    summary: "Muy veloz, redacción y razonamiento de alto nivel.",
    hardwareNote: "Estaciones de trabajo con 24-32 GB RAM o consumo por API.",
    defaultTemperature: 0.45,
    supportsOpenRouterDirectly: true,
    providerUrl: "https://openrouter.ai/google/gemma-4-26b-a4b-it",
  },
  {
    id: "qwen/qwen3.8-27b",
    freeId: "qwen/qwen3.8-27b:free",
    name: "Qwen 3.8 27B",
    family: "Qwen",
    params: "27B",
    license: "Apache 2.0",
    size: "17,5 GB",
    deployment: "API / Servidor",
    summary: "Razonamiento analítico profundo y visión-lenguaje.",
    hardwareNote: "Análisis complejo y programación vía API o GPU de 24 GB.",
    defaultTemperature: 0.4,
    supportsOpenRouterDirectly: true,
    providerUrl: "https://openrouter.ai/es/qwen/qwen3.8-27b",
  },
  {
    id: "google/gemma-4-31b-it",
    freeId: "google/gemma-4-31b-it:free",
    name: "Gemma 4 31B",
    family: "Gemma",
    params: "31B",
    license: "Apache 2.0",
    size: "20,0 GB",
    deployment: "API / Servidor",
    summary: "Máxima calidad redaccional y matiz cultural en Gemma.",
    hardwareNote: "Consumo vía API (Cerebras, OpenRouter) o servidores.",
    defaultTemperature: 0.5,
    supportsOpenRouterDirectly: true,
    providerUrl: "https://openrouter.ai/es/google/gemma-4-31b-it:free",
  },
  {
    id: "BSC-LT/ALIA-40b-instruct-2606",
    name: "ALIA 40B Instruct (2606)",
    family: "Salamandra / ALIA",
    params: "40B",
    license: "Apache 2.0",
    size: "25,0 GB",
    deployment: "API / Servidor",
    summary: "Modelo fundacional hispano de gran escala.",
    hardwareNote: "Despliegue institucional, servidores dedicados o API compatible.",
    defaultTemperature: 0.15,
    supportsOpenRouterDirectly: false,
    providerUrl: "https://huggingface.co/BSC-LT/ALIA-40b-instruct-2606",
  },
];

export function getModelById(id: string): ModelOption | undefined {
  return MODEL_OPTIONS.find((m) => m.id === id || m.freeId === id);
}
