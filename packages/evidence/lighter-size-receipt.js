import { sealDocument } from './integrity.js';
import { evaluateLighterSize } from '../agent-modules/lighter-size.js';
export function createLighterSizeReceipt(bookReceipt,input,options){
  const review=evaluateLighterSize(bookReceipt,input,options);
  return sealDocument({schema:'cofferhouse.robinhood.lighter-size-receipt.v1',generatedAt:review.evaluatedAt,sourceBook:structuredClone(bookReceipt),review,execution:{enabled:false,signed:false,submitted:false}},'lighter-size');
}
