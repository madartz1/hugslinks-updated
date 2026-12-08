import { getDeployStore } from '@netlify/blobs';
import { makePreviewHandler } from './_shared/hugs-hold-preview.mjs';

export default makePreviewHandler({ getStore:()=>getDeployStore('hugs-hold-rehearsal') });
