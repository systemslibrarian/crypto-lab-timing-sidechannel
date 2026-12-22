import { defineConfig, configDefaults } from "vitest/config";
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

export default defineConfig({
  worker: { format: 'es' as const },
  plugins: [
    pyodideAssets(),
    pythonKit({ directory: 'python', fileName: 'timing-sidechannel-python-kit.zip', prefix: 'timing-sidechannel-python-kit' }),
  ],
  base: "/crypto-lab-timing-sidechannel/",
  build: { target: 'es2022' },
  test: {
    include: ["src/**/*.test.ts"],
    exclude: [...configDefaults.exclude, "e2e/**"]
  }
});
