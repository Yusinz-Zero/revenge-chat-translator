import { readFile, writeFile, readdir, mkdir } from "fs/promises";
import { createHash } from "crypto";
import { rollup } from "rollup";
import esbuild from "rollup-plugin-esbuild";
import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";

const plugins = [
    nodeResolve({
        extensions: [".ts", ".tsx", ".js", ".jsx", ".mjs"],
    }),
    commonjs(),
    esbuild({
        target: "es2019",
        minify: true,
        jsx: "transform",
        jsxFactory: "React.createElement",
        jsxFragment: "React.Fragment",
    }),
];

for (const plug of await readdir("./plugins")) {
    const manifestPath = `./plugins/${plug}/manifest.json`;
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const outDir = `./dist/${plug}`;
    const outPath = `${outDir}/index.js`;

    await mkdir(outDir, { recursive: true });

    try {
        const bundle = await rollup({
            input: `./plugins/${plug}/${manifest.main}`,
            external: (id) =>
                id.startsWith("@vendetta") ||
                id === "react" ||
                id === "react-native",
            onwarn(warning, warn) {
                if (warning.code === "CIRCULAR_DEPENDENCY") return;
                if (warning.code === "MISSING_GLOBAL_NAME") return;
                warn(warning);
            },
            plugins,
        });

        await bundle.write({
            file: outPath,
            globals(id) {
                if (id.startsWith("@vendetta")) {
                    return id.substring(1).replace(/\//g, ".");
                }
                const map = {
                    react: "vendetta.metro.common.React",
                    "react-native": "vendetta.metro.common.ReactNative",
                };
                return map[id] || null;
            },
            format: "iife",
            compact: true,
            exports: "named",
        });

        await bundle.close();

        const toHash = await readFile(outPath);
        manifest.hash = createHash("sha256").update(toHash).digest("hex");
        manifest.main = "index.js";
        const manifestJson = JSON.stringify(manifest, null, 2);
        await writeFile(`${outDir}/manifest.json`, manifestJson);

        // Also mirror to docs/ for GitHub Pages deployment
        const docsDir = `./docs/${plug}`;
        await mkdir(docsDir, { recursive: true });
        await writeFile(`${docsDir}/index.js`, toHash);
        await writeFile(`${docsDir}/manifest.json`, manifestJson);

        console.log(`Successfully built ${manifest.name} -> ${outDir}/ and ${docsDir}/`);
    } catch (e) {
        console.error(`Failed to build plugin "${plug}":`, e);
        process.exit(1);
    }
}
