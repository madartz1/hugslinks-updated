import { lineDetail, RETAIL_CENTS } from '../../app/hugs-bundle-model.mjs';

// Printful can return estimates and draft costs as numbers or decimal strings.
export function printfulMoneyCents(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(String(value));
  return match ? Number(match[1])*100 + Number((match[2]??'').padEnd(2,'0')) : null;
}

const origin = 'https://api.printful.com';
const validId = value => Number.isSafeInteger(value) && value > 0;
// Pin the two visually distinct mug designs to their verified store products.
const pinnedProductIds = new Map([['hugs-mug',505542132],['fluff-mug',509533925]]);
const reference = /^[A-Za-z0-9_-]{6,50}$/;

export function bundleSupplier({ token, storeId, variants, request = fetch, allowConfirmation = false }) {
  if (typeof token !== 'string' || token.length < 16 || /\s/.test(token) ||
      !validId(storeId) || !variants || typeof variants !== 'object' || Array.isArray(variants)) {
    throw new Error('PRINTFUL_BUNDLE_CONFIG_REQUIRED');
  }

  async function api(path, payload, allowMissing = false) {
    const response = await request(origin + path, {
      method: payload ? 'POST' : 'GET', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: 'application/json', 'X-PF-Store-Id': String(storeId),
        Authorization: 'Bearer ' + token, ...(payload ? { 'Content-Type': 'application/json' } : {})
      },
      ...(payload ? { body: JSON.stringify(payload) } : {})
    });
    const body = await response.json();
    if (allowMissing && response.status === 404 && body?.code === 404) return null;
    if (!response.ok || body?.code !== response.status || !body.result) throw new Error('PRINTFUL_REQUEST_FAILED');
    return body.result;
  }

  return {
    async resolveVariants(lines) {
      const requested = lines.map(line => {
        const detail = lineDetail(line);
        const config = Object.hasOwn(variants, line.variantId) && variants[line.variantId];
        const pinnedProductId = pinnedProductIds.get(detail?.product.id);
        if (!detail || !validId(config?.productId) ||
            (pinnedProductId && config.productId !== pinnedProductId) || !validId(config.catalogVariantId) ||
            !reference.test(config.externalId ?? '') || typeof config.file !== 'string' || !config.file ||
            !['front', 'default'].includes(config.placement)) throw new Error('PRINTFUL_VARIANT_UNMAPPED');
        return { line, detail, config };
      });
      const products = new Map(await Promise.all([...new Set(requested.map(x => x.config.productId))]
        .map(async id => [id, await api('/store/products/' + id)])));
      return requested.map(({ line, detail, config }) => {
        const product = products.get(config.productId);
        const matches = product?.sync_variants?.filter(row => row.external_id === config.externalId) ?? [];
        const row = matches[0];
        if (product?.sync_product?.id !== config.productId || product.sync_product.is_ignored !== false ||
            matches.length !== 1 || !validId(row.id) || row.sync_product_id !== config.productId ||
            row.variant_id !== config.catalogVariantId || row.synced !== true || row.is_ignored !== false ||
            row.availability_status !== 'active' || (row.currency && row.currency !== 'USD') ||
            typeof row.retail_price !== 'string' || !/^\d{1,4}\.\d{2}$/.test(row.retail_price) ||
            Number(row.retail_price.replace('.', '')) !== RETAIL_CENTS[detail.product.id] ||
            !row.files?.some(file => file.status === 'ok' && file.filename === config.file &&
              (config.fileId ? file.id === config.fileId : validId(file.id)) &&
              (file.type === config.placement || (config.placement === 'front' && file.type === 'default')))) {
          throw new Error('PRINTFUL_VARIANT_NOT_VERIFIED');
        }
        return { sku: line.variantId, quantity: line.quantity, syncVariantId: row.id };
      });
    },
    lookup(id) {
      if (!/^hgb-[a-f0-9]{28}$/.test(id)) throw new Error('INVALID_DRAFT_REFERENCE');
      return api('/orders/@' + id, undefined, true);
    },
    confirm(id) {
      if (allowConfirmation !== true || !validId(id)) throw new Error('CONFIRMATION_DISABLED');
      return api('/orders/' + id + '/confirm', {});
    },
    createDraft(payload) {
      return api('/orders?confirm=false&update_existing=false', payload);
    }
  };
}
