import config from '../src/consultation.json' with { type: 'json' };
const { url, fields } = config;
function encode(answers) {
  if (!Array.isArray(answers) || answers.length !== fields.length) return;
  const body = new URLSearchParams({pageHistory:'0', fvv:'1'});
  for (const [i, {id, options}] of fields.entries()) {
    const key = 'entry.' + id;
    let values = answers[i];
    if (i === 0) {
      if (!Array.isArray(values) || values.length !== 2 ||
          values.some(part => typeof part !== 'string' || !part.trim())) return;
      values = [values.map(part => part.trim()).join(' ')];
    }
    if (!Array.isArray(values) || !values.length || values.length > ([3,4].includes(i) ? options.length + (i===4 ? 1 : 0) : 1)) return;
    for (const raw of values) {
      if (typeof raw !== 'string') return;
      const value = raw.trim();
      if (!value || value.length > (i===5 ? 4000 : 250)) return;
      if (i===1 && !/^\+?[\d ()-]+$/.test(value)) return;
      if (i===1 && !/^\d{7,15}$/.test(value.replace(/\D/g,''))) return;
      if (i===2 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return;
      if (i===4 && value.startsWith('other:')) {
        const other = value.slice(6).trim();
        if (!other || body.has(key+'.other_option_response')) return;
        body.append(key,'__other_option__');
        body.append(key+'.other_option_response',other);
      } else {
        if (options.length && !options.includes(value)) return;
        body.append(key,value);
      }
    }
    if (options.length) body.append(key+'_sentinel','');
  }
  return body;
}

export default async function consultation(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (!req.headers['content-type']?.startsWith('application/json') || req.headers['sec-fetch-site']==='cross-site') return res.status(403).end();
  const body = encode(req.body?.answers);
  if (!body) return res.status(400).end();
  try {
    const response = await fetch(url.replace('/viewform','/formResponse'), {
      method:'POST', body, redirect:'error', signal:AbortSignal.timeout(12000),
      headers:{'Accept-Language':'en'}
    });
    const html = await response.text();
    if (response.ok && !/<form\b/i.test(html) &&
        (/class="[^"]*\bvHW8K\b|Your response has been recorded|Submit another response|Відповідь записано|Надіслати іншу відповідь/i.test(html)))
      return res.status(204).end();
  } catch {
    // Never log application data or retry a potentially accepted submission.
  }
  return res.status(502).end();
}
