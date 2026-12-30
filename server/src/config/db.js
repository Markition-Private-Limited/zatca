import mongoose from 'mongoose';

// One connection per running copy of the server. On Vercel a function instance serves many requests, so the
// connection (and the one-time setup) is kept between requests instead of being opened again each time.
let connecting = null;

export function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose.connection);
  if (connecting) return connecting;
  const uri = process.env.MONGO_URI;
  if (!uri) return Promise.reject(new Error('MONGO_URI is not set'));
  connecting = mongoose
    .connect(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000, bufferCommands: false })
    .then((m) => {
      console.log('MongoDB connected');
      return m.connection;
    })
    .catch((err) => {
      connecting = null; // let the next request try again
      throw err;
    });
  return connecting;
}
