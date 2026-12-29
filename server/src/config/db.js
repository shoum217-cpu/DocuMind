const mongoose = require("mongoose");

const connectDB = async ({ allowFailure = false, serverSelectionTimeoutMS = 5000 } = {}) => {
    const startMs = Date.now();
    try {
        await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS,
            family: 4
        });
        const durationMs = Date.now() - startMs;
        console.log(
            `MongoDB connected successfully! (database: ${mongoose.connection.name}, duration: ${durationMs}ms)`
        );
        return { connected: true, error: null, dbName: mongoose.connection.name, durationMs };
    } catch (error) {
        const durationMs = Date.now() - startMs;
        if (error && error.code === 13297) {
            console.error(
                `MongoDB database case mismatch (code 13297): configured database name does not match existing database casing.`
            );
        } else {
            console.error(`MongoDB connection failed (${durationMs}ms):`, error.message);
        }
        if (allowFailure) {
            return { connected: false, error: error.message, dbName: null, durationMs };
        }
        process.exit(1);
    }
};

module.exports = connectDB;
