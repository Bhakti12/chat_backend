import express from "express";
import bodyParser from "body-parser";
import * as dotenv from "dotenv";
import { config } from "./src/config/env.js";

dotenv.config();
const app = express();

const port = config.PORT;

app.use(express.json());
app.use(bodyParser.urlencoded({extended: false}));

app.listen(port, () => {
    console.log(`server running on ${port}`);
});