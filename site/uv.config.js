// __BASE__ is replaced at deploy time ("/" or "/<repo>/").
self.__uv$config = {
  prefix: "__BASE__service/",
  encodeUrl: Ultraviolet.codec.xor.encode,
  decodeUrl: Ultraviolet.codec.xor.decode,
  handler: "__BASE__uv/uv.handler.js",
  client: "__BASE__uv/uv.client.js",
  bundle: "__BASE__uv/uv.bundle.js",
  config: "__BASE__uv/uv.config.js",
  sw: "__BASE__uv/uv.sw.js",
};
