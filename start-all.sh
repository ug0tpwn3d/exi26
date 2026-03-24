
echo "🚀 Starting MindScoreAI Full Stack..."
echo ""


if [ ! -d "backend" ] || [ ! -d "MindScoreAI" ]; then
    echo "❌ Error: backend or MindScoreAI directory not found"
    exit 1
fi

echo "📦 Starting Backend (Port 5000)..."
cd backend
npm run dev &
BACKEND_PID=$!

echo "⏳ Waiting for backend to start..."
sleep 3

echo ""
echo "🎨 Starting Frontend (Port 3000)..."
cd ../MindScoreAI
npm run dev &
FRONTEND_PID=$!

echo ""
echo "✅ Both servers are starting!"
echo ""
echo "📍 Frontend:  http://localhost:3000"
echo "🔧 Backend:   http://localhost:5000"
echo ""
echo "Press Ctrl+C to stop both servers"
echo ""


wait $BACKEND_PID $FRONTEND_PID
