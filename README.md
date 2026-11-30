# Taller de escritura · Manual de estilo de Moris Polanco

Aplicación web en Next.js (App Router) lista para desplegar en **Vercel** que utiliza la API de **OpenRouter** para redactar textos en español siguiendo el *Manual de estilo para la escritura de textos en español (guía de autor · Moris Polanco, v1.4)*.

## Modelos disponibles

| Modelo | Familia y licencia | Tamaño | Identificador en API | Uso recomendado |
| :--- | :--- | :--- | :--- | :--- |
| **Gemma 4 26B A4B (MoE)** | Gemma · Apache 2.0 | 16,5 GB (4B activos) | `google/gemma-4-26b-a4b-it` (y `:free`) | Muy veloz; redacción y razonamiento de alto nivel |
| **Qwen 3.8 27B** | Qwen · Apache 2.0 | 17,5 GB | `qwen/qwen3.8-27b` (y `:free`) | Razonamiento analítico profundo y visión-lenguaje |
| **Gemma 4 31B** | Gemma · Apache 2.0 | 20,0 GB | `google/gemma-4-31b-it` (y `:free`) | Máxima calidad redaccional y matiz cultural en Gemma |
| **ALIA 40B Instruct (2606)** | Salamandra / ALIA · Apache 2.0 | 25,0 GB | `BSC-LT/ALIA-40b-instruct-2606` | Modelo fundacional hispano de gran escala |

> **Nota sobre ALIA 40B Instruct (2606):** si tu cuenta de OpenRouter no expone el identificador `BSC-LT/ALIA-40b-instruct-2606`, puedes configurar `ALIA_API_BASE_URL` y `ALIA_API_KEY` en las variables de entorno de Vercel (o desde el botón **Ajustes de API** en la interfaz) para conectarlo a tu servidor vLLM, despliegue institucional o endpoint compatible con OpenAI. La aplicación aplica automáticamente la temperatura recomendada por el Barcelona Supercomputing Center (`0,15`, sin penalización de repetición).

## Cómo subir a GitHub y desplegar en Vercel

1. Descomprime el archivo ZIP y entra en la carpeta del proyecto.
2. Inicializa el repositorio y súbelo a GitHub:
   ```bash
   git init
   git add .
   git commit -m "Versión inicial del taller de escritura"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/taller-escritura-moris.git
   git push -u origin main
   ```
3. Entra en [vercel.com](https://vercel.com), haz clic en **Add New → Project** e importa tu repositorio de GitHub.
4. En **Environment Variables**, añade:
   - `OPENROUTER_API_KEY`: tu clave de [openrouter.ai/keys](https://openrouter.ai/keys).
   - *(Opcional)* `NEXT_PUBLIC_APP_URL`: la URL que asigne Vercel.
   - *(Opcional, para ALIA 40B)* `ALIA_API_BASE_URL` y `ALIA_API_KEY`.
5. Haz clic en **Deploy**.

## Desarrollo local

```bash
cp .env.example .env.local
# Añade tu OPENROUTER_API_KEY en .env.local
npm install
npm run dev
```

Abre `http://localhost:3000` en tu navegador.
