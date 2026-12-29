module.exports = {
  testDir: "tests",
  timeout: 18000,
  webServer: {
    command: "python3 -m http.server 18644 --bind 127.0.0.1 -d dist",
    url: "http://127.0.0.1:18644",
  },
  use: {
    baseURL: "http://127.0.0.1:18644",
    channel: "chrome",
    viewport: { width: 375, height: 812 },
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
};
