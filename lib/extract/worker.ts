import {answerRequest, type DetectorAnswer, type DetectorCache, type DetectorRequest} from './protocol';

let cache: DetectorCache | null = null;

const reply = (message: DetectorAnswer) => (self as unknown as {postMessage: (message: DetectorAnswer) => void}).postMessage(message);

self.addEventListener('message', (event: MessageEvent<DetectorRequest>) => {
  const answered = answerRequest(cache, event.data);
  cache = answered.cache;
  reply(answered.answer);
});
