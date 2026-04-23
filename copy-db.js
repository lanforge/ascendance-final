const { MongoClient } = require('mongodb');
require('dotenv').config();

// We'll extract the base connection string from the URI in .env, or use a hardcoded one
const uri = process.env.MONGODB_URI || "mongodb+srv://damian:wJwxO0xQYgrLV9AH@altoev.u9lcgej.mongodb.net/ascendance-beta?retryWrites=true&w=majority&appName=Altoev";

// Strip out the database name to get the base URI
const baseUriMatch = uri.match(/^(mongodb(?:\+srv)?:\/\/[^\/]+\/)[^\?]+(\?.*)?$/);
const baseUri = baseUriMatch ? `${baseUriMatch[1]}${baseUriMatch[2] || ''}` : uri;

async function copyDatabase() {
  const client = new MongoClient(baseUri);

  try {
    await client.connect();
    console.log("Connected to MongoDB cluster successfully.");

    const sourceDbName = 'ascendance';
    const targetDbName = 'ascendance-beta';
    
    const sourceDb = client.db(sourceDbName);
    const targetDb = client.db(targetDbName);

    // Get all collections in the source database
    const collections = await sourceDb.listCollections().toArray();
    console.log(`Found ${collections.length} collections in ${sourceDbName}.`);

    for (const collInfo of collections) {
      const collName = collInfo.name;
      console.log(`\nProcessing collection: ${collName}`);

      const sourceColl = sourceDb.collection(collName);
      const targetColl = targetDb.collection(collName);

      // Fetch all documents from the source collection
      const documents = await sourceColl.find({}).toArray();
      console.log(`  Found ${documents.length} documents in source.`);

      // Clear the target collection before copying to prevent duplicates
      await targetColl.deleteMany({});
      console.log(`  Cleared existing documents in target collection.`);

      // Insert into target collection
      if (documents.length > 0) {
        await targetColl.insertMany(documents);
        console.log(`  Successfully copied ${documents.length} documents to target.`);
      } else {
        console.log(`  Skipping insert since collection is empty.`);
      }
    }

    console.log("\nDatabase copy completed successfully!");
  } catch (err) {
    console.error("Error during database copy:", err);
  } finally {
    await client.close();
  }
}

copyDatabase();