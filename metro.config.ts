const { withNativeWind } = require("nativewind/metro");
const { getDefaultConfig } = require("expo/metro-config");

const config = withNativeWind(getDefaultConfig(__dirname), {
  input: "./global.css",
});

// Forward Titen API requests during local web development.
const enhance = config.server?.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware(handler, server) {
    const next = enhance ? enhance(handler, server) : handler;
    return (req, res, done) => {
      if (
        !/^\/api\/(audio\/object|device\/(codes|token|logout)|heartbeat|meetings|audio-chunks(\/[\w-]+\/uploaded)?|transcription-sessions(\/[\w-]+\/end)?)(\?|$)/.test(
          req.url,
        )
      ) {
        return next(req, res, done);
      }

      const headers = {};
      for (const key of [
        "content-type",
        "authorization",
        "content-length",
        "x-titen-soniox-realtime-model",
      ]) {
        if (req.headers[key]) headers[key] = req.headers[key];
      }

      const upstream = require("node:https").request(
        {
          hostname: "titen.nggalek.co",
          method: req.method,
          path: req.url,
          headers,
        },
        (response) => {
          res.writeHead(response.statusCode, {
            "cache-control": "no-store",
            "content-type": "application/json",
          });
          response.pipe(res);
        },
      );
      upstream.on("error", () => {
        res.statusCode = 502;
        res.end();
      });
      req.pipe(upstream);
    };
  },
};

module.exports = config;
