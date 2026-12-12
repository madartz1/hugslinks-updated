import {makeAccess} from '../function-libs/motion-owner-test.mjs';
import {readOriginal} from '../function-libs/motion-owner-test-services.mjs';
import {publicCard} from '../function-libs/_motion-hugs.mjs';
export default makeAccess({readCard:readOriginal,project:publicCard});
