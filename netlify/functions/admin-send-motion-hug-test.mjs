import {makeSend} from '../function-libs/motion-owner-test.mjs';
import {readOriginal,sendTestEmail} from '../function-libs/motion-owner-test-services.mjs';
export default makeSend({readCard:readOriginal,send:sendTestEmail});
