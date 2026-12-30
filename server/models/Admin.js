// Describes how an admin is stored in MongoDB.
import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true, // MongoDB refuses a second admin with the same username
      lowercase: true, // "Admin" and "admin" are the same user
      trim: true,
    },
    // Only the bcrypt hash is stored, never the password itself.
    // "select: false" leaves the hash out of query results unless we ask for it.
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true } // adds createdAt and updatedAt
);

export default mongoose.model('Admin', adminSchema);
