# 📊 Amazon Seller Analytics Dashboard

An interactive dashboard designed to help Amazon sellers understand their transaction and settlement data with clarity.

Built with Streamlit and a custom HTML/JavaScript interface for a clean, app-like experience.

---

## 🚀 What You Can Do

- Upload Amazon settlement (transaction) data
- Analyze net proceeds, fees, and sales trends
- Identify top-performing products
- Explore geographic performance
- Review detailed transaction-level data

---

## 📈 Key Features

- Clean, full-screen dashboard experience (no Streamlit UI clutter)
- Multiple analysis views:
  - Overview
  - Products
  - Financials
  - Geography
  - Raw Data
- Interactive charts powered by Chart.js
- Built-in sample dataset for testing
- Fast and lightweight (runs locally)

---

## 📂 Project Structure


app.py
static/
requirements.txt
README.md


---

## 🧪 How to Run

### 1. Install dependencies

pip install -r requirements.txt


### 2. Start the app

streamlit run app.py


Then open:

http://localhost:8501


---

## 📁 Data Format

- Supports Amazon settlement-style TSV files
- Sample data included in `static/amazon_sample.tsv`

---

## ⚠️ Notes

- Internet connection required (for charts and maps)
- All static files must remain in the `static/` folder
- If moving `app.py`, update file path logic accordingly

---

## 💡 Future Improvements

- AI-generated business insights
- Exportable reports
- Multi-store comparison

---

## 👤 Author
Mark
