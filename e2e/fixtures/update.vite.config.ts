import { mergeConfig } from "vite";
import config from "../../vite.config.ts";

// A second real production build with a distinguishable shell and precache revision.
export default mergeConfig(config, {
  plugins: [
    {
      name: "test-release",
      transformIndexHtml: (html: string) =>
        html.replace("</head>", '<meta name="test-release" content="second"></head>'),
    },
  ],
});
