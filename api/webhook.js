// api/webhook.js - FIXED for Vercel
const { createClient } = require('@supabase/supabase-js');

module.exports = async function handler(req, res) {
  // Allow GET for testing in browser
  if (req.method === 'GET') {
    return res.status(200).json({ 
      status: 'Webhook is LIVE', 
      message: 'Send POST request from TradingView',
      env_check: {
        has_url: !!process.env.SUPABASE_URL,
        has_key: !!process.env.SUPABASE_SERVICE_KEY
      }
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST only' });
  }

  try {
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_KEY
    );

    const { symbol, action, price, strategy } = req.body;
    console.log('Received:', req.body);

    if (!symbol || !action || !price) {
      return res.status(400).json({ error: 'Missing symbol/action/price' });
    }

    // Find open trade
    const { data: openTrade } = await supabase
      .from('trades')
      .select('*')
      .eq('symbol', symbol)
      .eq('status', 'OPEN')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (action.toLowerCase() === 'buy') {
      if (openTrade) {
        return res.status(200).json({ message: 'Already in position' });
      }
      const { data } = await supabase.from('trades').insert([{
        symbol,
        strategy: strategy || 'default',
        action,
        entry_price: parseFloat(price),
        status: 'OPEN'
      }]).select().single();

      return res.status(200).json({ message: 'BUY logged - ENTRY video should be created', trade: data });
    }

    if (action.toLowerCase() === 'sell') {
      if (!openTrade) {
        return res.status(200).json({ message: 'No open position to close' });
      }
      const pnl = parseFloat(price) - openTrade.entry_price;
      const { data } = await supabase
        .from('trades')
        .update({
          exit_price: parseFloat(price),
          exit_time: new Date().toISOString(),
          status: 'CLOSED',
          pnl: pnl
        })
        .eq('id', openTrade.id)
        .select()
        .single();

      return res.status(200).json({ message: 'SELL logged - EXIT followup video should be created', trade: data, pnl });
    }

    return res.status(200).json({ message: 'Unknown action' });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message });
  }
}
