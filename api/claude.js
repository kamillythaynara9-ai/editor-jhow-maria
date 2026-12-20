// Assistente do editor: repassa o pedido para a API do Claude.
// Precisa da variável ANTHROPIC_API_KEY na Vercel. Opcional: EDITOR_SENHA (senha pedida no editor).
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'use POST' });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(501).json({ error: 'sem_chave' });
  const senha = process.env.EDITOR_SENHA;
  if (senha && req.headers['x-senha'] !== senha) return res.status(401).json({ error: 'senha' });
  const { prompt, image } = req.body || {};
  if (!prompt || typeof prompt !== 'string') return res.status(400).json({ error: 'sem pedido' });
  const content = [];
  if (typeof image === 'string' && image.length < 3_000_000) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
  content.push({ type: 'text', text: prompt.slice(0, 200000) });
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5', max_tokens: 2500, messages: [{ role: 'user', content }] }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error: (j.error && j.error.message) || 'erro na API' });
    res.status(200).json({ text: (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('') });
  } catch (e) {
    res.status(502).json({ error: String(e && e.message || e) });
  }
};
