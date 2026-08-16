// api/webhook.js - Deploy this to Vercel
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).send('POST only')

  const { symbol, action, price, strategy, order } = req.body
  console.log('Signal:', req.body)

  // 1. Find if there is an OPEN position for this symbol+strategy
  const { data: openTrade } = await supabase
    .from('trades')
    .select('*')
    .eq('symbol', symbol)
    .eq('strategy', strategy)
    .eq('status', 'OPEN')
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (action.toLowerCase() === 'buy') {
    if (openTrade) {
      return res.status(200).json({ message: 'Already in position, ignoring BUY' })
    }
    // CREATE NEW POSITIONAL ENTRY
    const { data, error } = await supabase.from('trades').insert([{
      symbol,
      strategy,
      action,
      entry_price: parseFloat(price),
      status: 'OPEN'
    }]).select().single()

    // TODO: Trigger your video creation here
    // await fetch(process.env.VIDEO_WORKER_URL, { method: 'POST', body: JSON.stringify(data) })

    return res.status(200).json({ message: 'Entry logged', trade: data })
  }

  if (action.toLowerCase() === 'sell') {
    if (!openTrade) {
      return res.status(200).json({ message: 'No open position to close' })
    }
    // CLOSE THE POSITIONAL TRADE - THIS IS YOUR FOLLOWUP MODE
    const pnl = parseFloat(price) - openTrade.entry_price
    const { data, error } = await supabase
      .from('trades')
      .update({
        exit_price: parseFloat(price),
        exit_time: new Date().toISOString(),
        status: 'CLOSED',
        pnl: pnl
      })
      .eq('id', openTrade.id)
      .select()
      .single()

    // TODO: Trigger EXIT video with P&L
    // await fetch(process.env.VIDEO_WORKER_URL, { method: 'POST', body: JSON.stringify({...data, isExit: true}) })

    return res.status(200).json({ message: 'Exit logged with P&L', trade: data, pnl })
  }

  return res.status(200).json({ message: 'Logged' })
}
