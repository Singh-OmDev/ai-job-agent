#!/bin/bash
set -e
echo "Setting up AI Job Application Agent..."

echo "Installing backend dependencies..."
cd backend
npm install
echo "Installing Playwright browser..."
npx playwright install chromium
cp .env.example .env
echo "Backend setup complete."

cd ../frontend
echo "Installing frontend dependencies..."
npm install
echo "Frontend setup complete."

cd ..
mkdir -p logs screenshots uploads

echo ""
echo "Setup complete!"
echo ""
echo "Next steps:"
echo "  1. Edit backend/.env and add your GROQ_API_KEY"
echo "  2. Start MongoDB"
echo "  3. Run 'cd backend && npm run dev' in Terminal 1"
echo "  4. Run 'cd frontend && npm start' in Terminal 2"
echo "  5. Open http://localhost:3000"
