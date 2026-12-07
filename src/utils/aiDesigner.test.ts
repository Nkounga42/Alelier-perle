import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiDesignerSystemPrompt,
  compileAiDesignToProjectState,
  extractJsonFromAiResponse,
  serializeProjectContextForAi,
} from './aiDesigner';
import {
  buildProviderRequest,
  callAiProvider,
  extractTextFromProviderResponse,
  normalizeProviderModelId,
} from './aiProviders';
import {
  AI_PROVIDERS,
  createDefaultAiSettings,
  getActiveApiKey,
  getActiveModel,
  maskApiKey,
  normalizeAiSettings,
} from './aiSettings';
import { isPatronCellActive } from './patternEngine';

test('normalizeAiSettings preserves keys, defaults models, and resolves active provider', () => {
  const defaults = createDefaultAiSettings();
  assert.equal(defaults.activeProvider, 'gemini');
  assert.equal(defaults.models.claude, AI_PROVIDERS.claude.defaultModel);

  const normalized = normalizeAiSettings({
    activeProvider: 'claude',
    keys: {
      claude: '  sk-ant-1234567890  ',
      gemini: '',
      openrouter: ' sk-or-v1-abcdef ',
    },
    models: {
      claude: 'claude-3-7-sonnet-latest',
      gemini: '',
      openrouter: 'openai/gpt-4o-mini',
    },
  });

  assert.equal(normalized.activeProvider, 'claude');
  assert.equal(getActiveApiKey(normalized), 'sk-ant-1234567890');
  assert.equal(getActiveModel(normalized), 'claude-3-7-sonnet-latest');
  assert.equal(normalized.models.gemini, AI_PROVIDERS.gemini.defaultModel);
  assert.equal(maskApiKey('sk-ant-1234567890'), 'sk-ant••••7890');
  assert.equal(maskApiKey(''), 'Non configurée');
});

test('buildProviderRequest and extractTextFromProviderResponse support Claude, Gemini, and OpenRouter', () => {
  const claudeReq = buildProviderRequest({
    provider: 'claude',
    apiKey: 'sk-ant-test',
    model: 'claude-sonnet-4-5',
    systemPrompt: 'sys',
    messages: [{ role: 'user', content: 'bracelet tigre' }],
  });
  assert.equal(claudeReq.url, 'https://api.anthropic.com/v1/messages');
  const claudeHeaders = claudeReq.init.headers as Record<string, string>;
  assert.equal(claudeHeaders['x-api-key'], 'sk-ant-test');
  assert.equal(claudeHeaders['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(
    extractTextFromProviderResponse('claude', {
      content: [{ type: 'text', text: '{"message":"ok"}' }],
    }),
    '{"message":"ok"}'
  );

  const geminiReq = buildProviderRequest({
    provider: 'gemini',
    apiKey: 'AIza-test',
    model: 'gemini-2.5-flash',
    systemPrompt: 'sys',
    messages: [{ role: 'user', content: 'bracelet tigre' }],
    expectJson: true,
  });
  assert.ok(geminiReq.url.includes('gemini-2.5-flash:generateContent'));
  const geminiHeaders = geminiReq.init.headers as Record<string, string>;
  assert.equal(geminiHeaders['x-goog-api-key'], 'AIza-test');
  assert.equal(
    extractTextFromProviderResponse('gemini', {
      candidates: [{ content: { parts: [{ text: '{"message":"ok"}' }] } }],
    }),
    '{"message":"ok"}'
  );

  const orReq = buildProviderRequest({
    provider: 'openrouter',
    apiKey: 'sk-or-test',
    model: 'anthropic/claude-sonnet-4',
    systemPrompt: 'sys',
    messages: [{ role: 'user', content: 'bracelet tigre' }],
  });
  assert.equal(orReq.url, 'https://openrouter.ai/api/v1/chat/completions');
  const orHeaders = orReq.init.headers as Record<string, string>;
  assert.equal(orHeaders.Authorization, 'Bearer sk-or-test');
  assert.equal(
    extractTextFromProviderResponse('openrouter', {
      choices: [{ message: { content: '{"message":"ok"}' } }],
    }),
    '{"message":"ok"}'
  );
});

test('callAiProvider surfaces clear error when API key is missing or HTTP fails', async () => {
  await assert.rejects(
    () =>
      callAiProvider({
        provider: 'claude',
        apiKey: '',
        model: 'claude-sonnet-4-5',
        systemPrompt: 'sys',
        messages: [{ role: 'user', content: 'hello' }],
      }),
    /Aucune clé API configurée/
  );

  const fakeFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ error: { message: 'Invalid key' } }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });

  await assert.rejects(
    () =>
      callAiProvider({
        provider: 'openrouter',
        apiKey: 'bad-key',
        model: 'openai/gpt-4o-mini',
        systemPrompt: 'sys',
        messages: [{ role: 'user', content: 'hello' }],
        fetchFn: fakeFetch,
      }),
    /Clé API OpenRouter invalide/
  );
});

test('Gemini strips models/ prefix and auto-recovers from 404 via available models list', async () => {
  assert.equal(
    normalizeProviderModelId('gemini', 'models/gemini-4-hydrogen'),
    'gemini-4-hydrogen'
  );

  let resolvedTo = '';
  const fakeFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('gemini-2.5-flash:generateContent')) {
      return new Response(
        JSON.stringify({ error: { message: 'Model not found' } }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('/v1beta/models?pageSize=100')) {
      return new Response(
        JSON.stringify({
          models: [
            {
              name: 'models/gemini-3.5-flash-lite',
              displayName: 'Gemini 3.5 Flash Lite',
              supportedGenerationMethods: ['generateContent'],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('gemini-3.5-flash-lite:generateContent')) {
      return new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: '{"message":"OK","design":null}' }] } },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('Not found', { status: 404 });
  };

  const text = await callAiProvider({
    provider: 'gemini',
    apiKey: 'AIza-valid',
    model: 'gemini-2.5-flash',
    systemPrompt: 'sys',
    messages: [{ role: 'user', content: 'test' }],
    fetchFn: fakeFetch,
    onModelResolved: (m) => {
      resolvedTo = m;
    },
  });

  assert.equal(resolvedTo, 'gemini-3.5-flash-lite');
  assert.equal(text, '{"message":"OK","design":null}');
});

test('extractJsonFromAiResponse parses raw JSON, fenced JSON, and conversational text fallback', () => {
  const fenced = extractJsonFromAiResponse(
    'Voici votre motif :\n```json\n{"message":"Bracelet prêt","design":{"templateId":"planche-libre","gridCols":6,"gridRows":5}}\n```'
  );
  assert.equal(fenced.message, 'Bracelet prêt');
  assert.equal(fenced.design?.templateId, 'planche-libre');

  const plain = extractJsonFromAiResponse('Utilisez du fil Fireline 0.15 mm.');
  assert.equal(plain.message, 'Utilisez du fil Fireline 0.15 mm.');
  assert.equal(plain.design, null);
});




// test('compileAiDesignToProjectState builds tiger-skin bracelet respecting mask, scale, rotation, and no-overlap', () => {
//   const compiled = compileAiDesignToProjectState({
//     projectName: 'Bracelet Peau de Tigre',
//     templateId: 'bracelet-manchette',
//     gridCols: 16,
//     gridRows: 6,
//     weavingType: 'peyote',
//     backgroundColor: '#fef3c7',
//     showGrid: true,
//     showThreads: false,
//     legend: {
//       O: { shape: 'circle', color: '#ea580c', cellScale: 88, rotation: 0, name: 'Orange tigre' },
//       N: { shape: 'diamond', color: '#111827', cellScale: 80, rotation: 45, name: 'Rayure onyx' },
//       A: { shape: 'triangle', color: '#f59e0b', cellScale: 74, rotation: 180, name: 'Ambre' },
//     },
//     patternRows: [
//       'OOONNOOOAAOOONNO',
//       'OONNOOOAAOOONNOO',
//       'ONNOOOAAOOONNOOO',
//       'NNOOOAAOOONNOOOA',
//       'NOOOAAOOONNOOOAA',
//       'OOOAAOOONNOOOAAA',
//     ],
//     beads: [
//       {
//         col: 8,
//         row: 3,
//         shape: 'star',
//         color: '#facc15',
//         cellScale: 96,
//         rotation: 18,
//         name: 'Étoile centrale',
//       },
//     ],
//   });

//   assert.equal(compiled.projectName, 'Bracelet Peau de Tigre');
//   assert.equal(compiled.state.templateId, 'bracelet-manchette');
//   assert.equal(compiled.state.gridCols, 16);
//   assert.equal(compiled.state.gridRows, 6);
//   assert.equal(compiled.state.weavingType, 'peyote');
//   assert.equal(compiled.state.backgroundColor, '#FEF3C7');
//   assert.ok(compiled.skippedOutOfMaskCount > 0);
//   assert.equal(compiled.skippedOverlapCount, 0);

//   // Every placed bead must lie strictly inside active bracelet mask cells
//   for (const bead of compiled.state.items) {
//     assert.equal(
//       isPatronCellActive('bracelet', bead.col, bead.row, 16, 6),
//       true
//     );
//   }

//   // Explicit override at (8, 3) must replace the underlying patternRows bead cleanly without overlap
//   const centerBeads = compiled.state.items.filter(
//     (b) => b.col === 8 && b.row === 3
//   );
//   assert.equal(centerBeads.length, 1);
//   assert.equal(centerBeads[0].shape, 'star');
//   assert.equal(centerBeads[0].color, '#FACC15');
//   assert.equal(centerBeads[0].cellScale, 96);
//   assert.equal(centerBeads[0].rotation, 18);

//   // Check rotated diamond & triangle properties were preserved
//   const rotatedDiamond = compiled.state.items.find((b) => b.shape === 'diamond');
//   assert.ok(rotatedDiamond);
//   assert.equal(rotatedDiamond.rotation, 45);
//   assert.equal(rotatedDiamond.cellScale, 80);
// });

// test('compileAiDesignToProjectState clamps out-of-range values safely', () => {
//   const compiled = compileAiDesignToProjectState({
//     templateId: 'unknown-template',
//     gridCols: 2,
//     gridRows: 999,
//     legend: {
//       X: { shape: 'invalid-shape' as never, color: 'not-hex', cellScale: 500, rotation: -45 },
//     },
//     patternRows: ['XXXXX', 'XXXXX', 'XXXXX', 'XXXXX', 'XXXXX'],
//   });

//   assert.equal(compiled.state.templateId, 'planche-libre');
//   assert.equal(compiled.state.gridCols, 5);
//   assert.equal(compiled.state.gridRows, 100);
//   const first = compiled.state.items[0];
//   assert.equal(first.shape, 'circle');
//   assert.equal(first.cellScale, 100);
//   assert.equal(first.rotation, 315);
// });

// test('serializeProjectContextForAi and buildAiDesignerSystemPrompt include project context', () => {
//   const compiled = compileAiDesignToProjectState({
//     projectName: 'Tigre Test',
//     templateId: 'planche-libre',
//     gridCols: 6,
//     gridRows: 5,
//     weavingType: 'peyote',
//     legend: { O: { shape: 'circle', color: '#EA580C', cellScale: 85, rotation: 0 } },
//     patternRows: ['OOOOOO', 'OOOOOO', 'OOOOOO', 'OOOOOO', 'OOOOOO'],
//   });

//   const ctx = serializeProjectContextForAi(compiled.state, 'Tigre Test');
//   assert.ok(ctx.includes('Tigre Test'));
//   assert.ok(ctx.includes('6 colonnes × 5 lignes'));
//   assert.ok(ctx.includes('peyote'));

//   const prompt = buildAiDesignerSystemPrompt({
//     state: compiled.state,
//     name: 'Tigre Test',
//   });
//   assert.ok(prompt.includes('CONTEXTE DU PROJET OUVERT'));
//   assert.ok(prompt.includes('bracelet-manchette'));
// });
