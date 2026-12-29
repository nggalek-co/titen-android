module.exports = require("nativewind/metro").withNativeWind(
  require("expo/metro-config").getDefaultConfig(__dirname),
  { input: "./global.css" },
);

// Web development uses the same origin as Metro. Forward only Titen device routes.
const enhance = module.exports.server?.enhanceMiddleware;
module.exports.server = {
  ...module.exports.server,
  enhanceMiddleware(handler, server) {
    const next = enhance ? enhance(handler, server) : handler;
    return (req, res, done) => {
      if (
        !/^\/api\/(audio\/object|device\/(codes|token|logout)|heartbeat|meetings|audio-chunks(\/[\w-]+\/uploaded)?|transcription-sessions(\/[\w-]+\/end)?)(\?|$)/.test(
          req.url,
        )
      )
        return next(req, res, done);
      const headers = {};
      for (const k of [
        "content-type",
        "authorization",
        "content-length",
        "x-titen-soniox-realtime-model",
      ])
        if (req.headers[k]) headers[k] = req.headers[k];
      const upstream = require("node:https").request(
        {
          hostname: "titen.nggalek.co",
          method: req.method,
          path: req.url,
          headers,
        },
        (r) => {
          res.writeHead(r.statusCode, {
            "cache-control": "no-store",
            "content-type": "application/json",
          });
          r.pipe(res);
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
