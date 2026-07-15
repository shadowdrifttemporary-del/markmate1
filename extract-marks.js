// Runs on Netlify's server, not in the browser — this is the only place
// the Anthropic API key ever exists, so it's never exposed to visitors.
const EXTRACTION_PROMPT = "You are looking at a photo of a marked exam/test paper. Find each question number and the marks the teacher has awarded (usually handwritten, often in red pen, as ticks/crosses, circled numbers, or 'awarded/out of' e.g. '4/5'). Also find a grand total if written on the page, and the student's name if it is visible on the page. Respond with ONLY valid JSON and nothing else (no markdown fences, no commentary), in exactly this shape: {\"studentName\": string or null, \"questions\": [{\"number\": string, \"awarded\": number or null, \"outOf\": number or null}], \"total\": {\"awarded\": number or null, \"outOf\": number or null}}. Use null for anything you cannot determine confidently. List questions in the order they appear.";

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'The site is missing its ANTHROPIC_API_KEY environment variable. Add it in Netlify: Site settings > Environment variables.' })
    };
  }

  let imageBase64;
  try {
    const body = JSON.parse(event.body || '{}');
    imageBase64 = body.imageBase64;
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Invalid request body' }) };
  }
  if (!imageBase64) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing imageBase64' }) };
  }

  try {
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5',
        max_tokens: 1000,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageBase64 } },
            { type: 'text', text: EXTRACTION_PROMPT }
          ]
        }]
      })
    });

    const data = await resp.json();
    if (!resp.ok) {
      return { statusCode: resp.status, body: JSON.stringify({ error: (data && data.error) || data }) };
    }
    return { statusCode: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: String(err && err.message || err) }) };
  }
};
