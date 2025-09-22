from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone, date
import cv2
import numpy as np
import mediapipe as mp
import base64
from PIL import Image
import io
import bcrypt
import jwt
from io import BytesIO
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# JWT Secret
JWT_SECRET = os.environ.get('JWT_SECRET', 'your-secret-key-change-in-production')

# Security
security = HTTPBearer()

# MediaPipe Face Detection
mp_face_detection = mp.solutions.face_detection
mp_drawing = mp.solutions.drawing_utils

# Face Detection Model
face_detection = mp_face_detection.FaceDetection(model_selection=0, min_detection_confidence=0.5)

# Helper Functions
def prepare_for_mongo(data):
    if isinstance(data, dict):
        for key, value in data.items():
            if isinstance(value, (date, datetime)):
                data[key] = value.isoformat()
            elif isinstance(value, dict):
                data[key] = prepare_for_mongo(value)
            elif isinstance(value, list):
                data[key] = [prepare_for_mongo(item) if isinstance(item, dict) else item for item in value]
    return data

def parse_from_mongo(item):
    if isinstance(item, dict):
        for key, value in item.items():
            if key.endswith('_date') and isinstance(value, str):
                try:
                    item[key] = datetime.fromisoformat(value).date()
                except:
                    pass
            elif key.endswith('_time') and isinstance(value, str):
                try:
                    item[key] = datetime.fromisoformat(value)
                except:
                    pass
    return item

def create_jwt_token(data: dict):
    return jwt.encode(data, JWT_SECRET, algorithm="HS256")

def verify_jwt_token(token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return payload
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None

async def get_current_admin(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    payload = verify_jwt_token(token)
    if payload is None:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    
    admin = await db.admins.find_one({"id": payload["admin_id"]})
    if admin is None:
        raise HTTPException(status_code=401, detail="Admin not found")
    return admin

def extract_face_features(image):
    """Extract face features using MediaPipe and OpenCV"""
    rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    results = face_detection.process(rgb_image)
    
    if not results.detections:
        return None
    
    # Get the first face detection
    detection = results.detections[0]
    bboxC = detection.location_data.relative_bounding_box
    ih, iw, _ = image.shape
    
    # Convert relative coordinates to absolute
    x = int(bboxC.xmin * iw)
    y = int(bboxC.ymin * ih)
    w = int(bboxC.width * iw)
    h = int(bboxC.height * ih)
    
    # Extract face region
    face_roi = image[y:y+h, x:x+w]
    
    if face_roi.size == 0:
        return None
    
    # Resize face to standard size for comparison
    face_resized = cv2.resize(face_roi, (128, 128))
    
    # Convert to grayscale and compute histogram
    gray_face = cv2.cvtColor(face_resized, cv2.COLOR_BGR2GRAY)
    hist = cv2.calcHist([gray_face], [0], None, [256], [0, 256])
    
    # Normalize histogram
    hist = cv2.normalize(hist, hist).flatten()
    
    return {
        'bbox': [x, y, w, h],
        'histogram': hist.tolist(),
        'face_image': cv2.imencode('.jpg', face_resized)[1].tobytes()
    }

def compare_faces(features1, features2, threshold=0.7):
    """Compare two face features"""
    if not features1 or not features2:
        return False
    
    hist1 = np.array(features1['histogram'])
    hist2 = np.array(features2['histogram'])
    
    # Calculate correlation coefficient
    correlation = cv2.compareHist(hist1, hist2, cv2.HISTCMP_CORREL)
    
    return correlation > threshold

# Models
class Admin(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    password_hash: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AdminCreate(BaseModel):
    username: str
    password: str

class AdminLogin(BaseModel):
    username: str
    password: str

class Student(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    roll_number: str
    face_features: Optional[dict] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    is_active: bool = True

class StudentCreate(BaseModel):
    name: str
    roll_number: str

class AttendanceRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    student_id: str
    student_name: str
    student_roll_number: str
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).date().isoformat())
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: str = "Present"
    confidence: float = 0.0

class AttendanceResponse(BaseModel):
    success: bool
    message: str
    student: Optional[dict] = None
    confidence: float = 0.0

# Auth Routes
@api_router.post("/auth/register")
async def register_admin(admin_data: AdminCreate):
    # Check if admin already exists
    existing_admin = await db.admins.find_one({"username": admin_data.username})
    if existing_admin:
        raise HTTPException(status_code=400, detail="Admin already exists")
    
    # Hash password
    password_hash = bcrypt.hashpw(admin_data.password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    
    admin = Admin(username=admin_data.username, password_hash=password_hash)
    admin_dict = prepare_for_mongo(admin.dict())
    
    await db.admins.insert_one(admin_dict)
    return {"message": "Admin registered successfully", "admin_id": admin.id}

@api_router.post("/auth/login")
async def login_admin(admin_data: AdminLogin):
    admin = await db.admins.find_one({"username": admin_data.username})
    if not admin:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not bcrypt.checkpw(admin_data.password.encode('utf-8'), admin['password_hash'].encode('utf-8')):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_jwt_token({"admin_id": admin['id']})
    return {"access_token": token, "token_type": "bearer"}

# Student Management Routes
@api_router.post("/students", response_model=Student)
async def create_student(
    name: str = Form(...),
    roll_number: str = Form(...),
    face_image: UploadFile = File(...),
    current_admin=Depends(get_current_admin)
):
    # Check if student already exists
    existing_student = await db.students.find_one({"roll_number": roll_number})
    if existing_student:
        raise HTTPException(status_code=400, detail="Student with this roll number already exists")
    
    # Process face image
    image_data = await face_image.read()
    nparr = np.frombuffer(image_data, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    if image is None:
        raise HTTPException(status_code=400, detail="Invalid image format")
    
    # Extract face features
    face_features = extract_face_features(image)
    if not face_features:
        raise HTTPException(status_code=400, detail="No face detected in the image")
    
    student = Student(name=name, roll_number=roll_number, face_features=face_features)
    student_dict = prepare_for_mongo(student.dict())
    
    await db.students.insert_one(student_dict)
    return student

@api_router.get("/students", response_model=List[Student])
async def get_students(current_admin=Depends(get_current_admin)):
    students = await db.students.find({"is_active": True}).to_list(1000)
    return [Student(**parse_from_mongo(student)) for student in students]

@api_router.get("/students/{student_id}", response_model=Student)
async def get_student(student_id: str, current_admin=Depends(get_current_admin)):
    student = await db.students.find_one({"id": student_id, "is_active": True})
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return Student(**parse_from_mongo(student))

@api_router.delete("/students/{student_id}")
async def delete_student(student_id: str, current_admin=Depends(get_current_admin)):
    result = await db.students.update_one(
        {"id": student_id},
        {"$set": {"is_active": False}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Student not found")
    return {"message": "Student deleted successfully"}

# Attendance Routes
@api_router.post("/attendance/mark", response_model=AttendanceResponse)
async def mark_attendance(face_image: UploadFile = File(...)):
    # Process uploaded image
    image_data = await face_image.read()
    nparr = np.frombuffer(image_data, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    if image is None:
        return AttendanceResponse(success=False, message="Invalid image format")
    
    # Extract face features from uploaded image
    face_features = extract_face_features(image)
    if not face_features:
        return AttendanceResponse(success=False, message="No face detected in the image")
    
    # Get all active students
    students = await db.students.find({"is_active": True, "face_features": {"$exists": True}}).to_list(1000)
    
    best_match = None
    best_confidence = 0.0
    
    # Compare with all students
    for student in students:
        if student.get('face_features'):
            if compare_faces(face_features, student['face_features']):
                correlation = cv2.compareHist(
                    np.array(face_features['histogram']), 
                    np.array(student['face_features']['histogram']), 
                    cv2.HISTCMP_CORREL
                )
                if correlation > best_confidence:
                    best_confidence = correlation
                    best_match = student
    
    if best_match and best_confidence > 0.7:
        # Check if attendance already marked today
        today = datetime.now(timezone.utc).date()
        existing_attendance = await db.attendance.find_one({
            "student_id": best_match['id'],
            "date": today.isoformat()
        })
        
        if existing_attendance:
            return AttendanceResponse(
                success=False, 
                message=f"Attendance already marked for {best_match['name']} today",
                student={
                    "id": best_match['id'],
                    "name": best_match['name'],
                    "roll_number": best_match['roll_number']
                },
                confidence=float(best_confidence)
            )
        
        # Mark attendance
        attendance = AttendanceRecord(
            student_id=best_match['id'],
            student_name=best_match['name'],
            student_roll_number=best_match['roll_number'],
            confidence=float(best_confidence)
        )
        attendance_dict = prepare_for_mongo(attendance.dict())
        await db.attendance.insert_one(attendance_dict)
        
        return AttendanceResponse(
            success=True,
            message=f"Attendance marked for {best_match['name']}",
            student={
                "id": best_match['id'],
                "name": best_match['name'],
                "roll_number": best_match['roll_number']
            },
            confidence=float(best_confidence)
        )
    else:
        return AttendanceResponse(success=False, message="Student not recognized")

@api_router.get("/attendance", response_model=List[AttendanceRecord])
async def get_attendance(
    date_filter: Optional[str] = None,
    current_admin=Depends(get_current_admin)
):
    query = {}
    if date_filter:
        try:
            filter_date = datetime.fromisoformat(date_filter).date()
            query["date"] = filter_date.isoformat()
        except:
            raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    
    attendance_records = await db.attendance.find(query).sort("timestamp", -1).to_list(1000)
    return [AttendanceRecord(**parse_from_mongo(record)) for record in attendance_records]

@api_router.get("/attendance/stats")
async def get_attendance_stats(current_admin=Depends(get_current_admin)):
    today = datetime.now(timezone.utc).date().isoformat()
    
    # Count today's attendance
    today_count = await db.attendance.count_documents({"date": today})
    
    # Count total active students
    total_students = await db.students.count_documents({"is_active": True})
    
    # Get recent attendance records
    recent_attendance = await db.attendance.find().sort("timestamp", -1).limit(10).to_list(10)
    
    return {
        "today_present": today_count,
        "total_students": total_students,
        "attendance_rate": round((today_count / max(total_students, 1)) * 100, 1),
        "recent_attendance": [AttendanceRecord(**parse_from_mongo(record)) for record in recent_attendance]
    }

# Test Routes
@api_router.get("/")
async def root():
    return {"message": "Face Recognition Attendance System API"}

@api_router.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "face_detection": "ready"
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()