import {ITEM_NUMBERS} from '@/components/magicBorderList';
import {answerStripRequest, type StripAnswer, type StripRequest} from '@/lib/strip/protocol';

const reply = (message: StripAnswer) => (self as unknown as {postMessage: (message: StripAnswer) => void}).postMessage(message);

self.addEventListener('message', (event: MessageEvent<StripRequest>) => {
  reply(answerStripRequest(event.data, ITEM_NUMBERS));
});
