export default async function handler(req, res) {
  try {
    const apiKey =
      process.env.FINNHUB_API_KEY || process.env.NEXT_PUBLIC_FINNHUB_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        ok: false,
        error: "FINNHUB_API_KEY not found in environment variables",
      });
    }

    const { tickers } = req.query;

    if (!tickers) {
      return res.status(400).json({
        ok: false,
        error: "Missing tickers parameter",
      });
    }

    const symbols = tickers.split(",");

    const results = {};

    for (const symbol of symbols) {
      try {
        const response = await fetch(
          `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${apiKey}`
        );

        const data = await response.json();

        results[symbol] = {
          price: data.c,
          change: data.d,
          percent: data.dp,
          high: data.h,
          low: data.l,
          open: data.o,
          prevClose: data.pc,
        };
      } catch (err) {
        results[symbol] = {
          error: "Failed to fetch data",
        };
      }
    }

    res.status(200).json({
      ok: true,
      data: results,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error.message,
    });
  }
}
