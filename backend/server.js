const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const path = require("path");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname + "/public"));

/* ================= DATABASE ================= */

mongoose.connect("mongodb://127.0.0.1:27017/InventoryDB", {
    serverSelectionTimeoutMS: 5000
})
.then(async () => {

    console.log("DB Connected");

    console.log("Database Name:", mongoose.connection.name);

    const collections = await mongoose.connection.db.listCollections().toArray();

    console.log("Collections:", collections);

})
.catch(err => {
    console.log("Mongo Error:", err);
});

/* ================= IMAGE UPLOAD ================= */

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "public/uploads");
    },

    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});

const upload = multer({ storage });

/* ================= SCHEMAS ================= */

const productSchema = new mongoose.Schema({
    name: String,
    price: Number,
    category: String,
    stock: Number,
    image: String
});

const Product = mongoose.model("Product", productSchema);

const cartSchema = new mongoose.Schema({
    productId: String,
    name: String,
    price: Number,
    quantity: Number
});

const Cart = mongoose.model("Cart", cartSchema);

const billSchema = new mongoose.Schema({
    customer: String,

    items: [
        {
            productId: String,
            name: String,
            price: Number,
            quantity: Number
        }
    ],

    total: Number,

    date: {
        type: Date,
        default: Date.now
    }
});

const Bill = mongoose.model("Bill", billSchema);

/* ================= PRODUCTS ================= */

/* Customer products */

app.get("/products/category/:category", async (req, res) => {

    try {

        console.log("Category API Called");

        const products = await Product.find({
            category: req.params.category
        });

        console.log(products);

        res.json(products);

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* Admin all products */

app.get("/products/all", async (req, res) => {

    console.log("API HIT");

    try {

        const products = await Product.find().lean();

        console.log("PRODUCTS:", products);

        return res.status(200).json(products);

    } catch (err) {

        console.log("REAL ERROR:", err);

        return res.status(500).json({
            error: err.message
        });

    }

});

/* Add product */

app.post("/products/add", upload.single("image"), async (req, res) => {

    try {

        const { name, price, category, stock } = req.body;

        await new Product({
            name,
            price: Number(price),
            category,
            stock: Number(stock),
            image: req.file ? "/uploads/" + req.file.filename : ""
        }).save();

        res.json({
            message: "Product Added"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* Update stock */

app.put("/products/update/:id", async (req, res) => {

    try {

        const { stock } = req.body;

        await Product.findByIdAndUpdate(
            req.params.id,
            {
                stock: Number(stock)
            }
        );

        res.json({
            message: "Stock Updated"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* Delete product */

app.delete("/products/delete/:id", async (req, res) => {

    try {

        await Product.findByIdAndDelete(req.params.id);

        res.json({
            message: "Product Deleted"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* Low stock */

app.get("/products/low", async (req, res) => {

    try {

        const products = await Product.find({
            stock: { $lt: 10 }
        });

        res.json(products);

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* ================= CART ================= */

app.post("/cart", async (req, res) => {

    try {

        const { productId, name, price, quantity } = req.body;

        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({
                error: "Product Not Found"
            });
        }

        if (Number(quantity) > product.stock) {
            return res.status(400).json({
                error: "Only " + product.stock + " available"
            });
        }

        const existing = await Cart.findOne({ productId });

        if (existing) {

            const newQty = existing.quantity + Number(quantity);

            if (newQty > product.stock) {
                return res.status(400).json({
                    error: "Stock Exceeded"
                });
            }

            existing.quantity = newQty;

            await existing.save();

        } else {

            await new Cart({
                productId,
                name,
                price: Number(price),
                quantity: Number(quantity)
            }).save();

        }

        res.json({
            message: "Added To Cart"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* Get cart */

app.get("/cart", async (req, res) => {

    try {

        const cart = await Cart.find();

        res.json(cart);

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* Update cart */

app.put("/cart/update/:id", async (req, res) => {

    try {

        const { quantity } = req.body;

        await Cart.findByIdAndUpdate(
            req.params.id,
            {
                quantity: Number(quantity)
            }
        );

        res.json({
            message: "Updated"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* Delete cart item */

app.delete("/cart/:id", async (req, res) => {

    try {

        await Cart.findByIdAndDelete(req.params.id);

        res.json({
            message: "Deleted"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* Clear cart */

app.delete("/cart", async (req, res) => {

    try {

        await Cart.deleteMany();

        res.json({
            message: "Cart Cleared"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* ================= CHECKOUT ================= */

app.post("/checkout", async (req, res) => {

    try {

        const customerName = req.body.name || "Guest";

        const cartItems = await Cart.find();

        if (cartItems.length === 0) {
            return res.status(400).json({
                error: "Cart Empty"
            });
        }

        let total = 0;

        for (let item of cartItems) {

            const product = await Product.findById(item.productId);

            if (item.quantity > product.stock) {

                return res.status(400).json({
                    error: item.name + " only " + product.stock + " available"
                });

            }

        }

        for (let item of cartItems) {

            await Product.findByIdAndUpdate(
                item.productId,
                {
                    $inc: {
                        stock: -item.quantity
                    }
                }
            );

            total += item.price * item.quantity;

        }

        await new Bill({
            customer: customerName,

            items: cartItems.map(item => ({
                productId: item.productId,
                name: item.name,
                price: item.price,
                quantity: item.quantity
            })),

            total

        }).save();

        await Cart.deleteMany();

        res.json({
            customer: customerName,
            items: cartItems,
            total,
            date: new Date()
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* ================= SALES ================= */

app.get("/sales", async (req, res) => {

    try {

        if (!req.query.date) {
            return res.json([]);
        }

        const selected = new Date(req.query.date);

        const startOfDay = new Date(
            selected.getFullYear(),
            selected.getMonth(),
            selected.getDate(),
            0, 0, 0
        );

        const endOfDay = new Date(
            selected.getFullYear(),
            selected.getMonth(),
            selected.getDate(),
            23, 59, 59
        );

        const bills = await Bill.find({
            date: {
                $gte: startOfDay,
                $lte: endOfDay
            }
        });

        res.json(bills);

    } catch (err) {

        console.log(err);

        res.status(500).json({
            error: err.message
        });
    }

});

/* ================= START ================= */

app.listen(3000, () => {
    console.log("Server Running On Port 3000");
});