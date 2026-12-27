import app from './app';

const port = Number(process.env.PORT) || 3400;

app.listen(port, (error) => {
  if (error) throw error;
  console.log(`The API of Knight Class listens on http://localhost:${port}`);
});
