import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import axios from 'axios';
import './App.css';

// Components
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { Badge } from './components/ui/badge';
import { Alert, AlertDescription } from './components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './components/ui/dialog';
import { toast } from 'sonner';
import { Toaster } from './components/ui/sonner';
import { Users, Camera, CheckCircle, UserPlus, BarChart3, Calendar, Settings } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Webcam Component
const WebcamCapture = ({ onCapture, isCapturing, autoCapture = false }) => {
  const videoRef = useRef();
  const canvasRef = useRef();
  const [stream, setStream] = useState(null);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (autoCapture && stream && countdown === 0) {
      const timer = setTimeout(() => {
        setCountdown(3);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [autoCapture, stream, countdown]);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => {
        if (countdown === 1) {
          capturePhoto();
          setCountdown(0);
        } else {
          setCountdown(countdown - 1);
        }
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480, facingMode: 'user' } 
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      toast.success('Camera activated successfully!');
    } catch (error) {
      toast.error('Camera access denied or not available');
      console.error('Camera error:', error);
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }
  };

  const capturePhoto = () => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    
    if (canvas && video && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0);
      
      canvas.toBlob((blob) => {
        onCapture(blob);
      }, 'image/jpeg', 0.8);
    } else {
      toast.error('Camera not ready, please wait...');
    }
  };

  return (
    <div className="flex flex-col items-center space-y-4">
      <div className="relative">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="w-96 h-72 bg-gray-200 rounded-lg shadow-lg border-4 border-blue-200"
        />
        <canvas ref={canvasRef} className="hidden" />
        
        {countdown > 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 rounded-lg">
            <div className="text-white text-6xl font-bold animate-pulse">
              {countdown}
            </div>
          </div>
        )}
        
        {stream && (
          <div className="absolute top-2 right-2 w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
        )}
      </div>
      
      <Button 
        onClick={capturePhoto} 
        disabled={isCapturing || countdown > 0 || !stream}
        className="flex items-center space-x-2 px-8 py-3 text-lg"
        size="lg"
      >
        <Camera className="w-5 h-5" />
        <span>
          {isCapturing ? 'Processing...' : 
           countdown > 0 ? `Capturing in ${countdown}...` : 
           'Take Photo'}
        </span>
      </Button>
    </div>
  );
};

// Main Attendance Component
const AttendanceMarking = ({ onAttendanceMarked }) => {
  const [isMarking, setIsMarking] = useState(false);
  const [result, setResult] = useState(null);
  const [showResult, setShowResult] = useState(false);

  const handleImageCapture = async (blob) => {
    setIsMarking(true);
    setResult(null);
    setShowResult(false);
    
    try {
      const formData = new FormData();
      formData.append('face_image', blob, 'attendance.jpg');
      
      const response = await axios.post(`${API}/attendance/mark`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      setResult(response.data);
      setShowResult(true);
      
      if (response.data.success) {
        toast.success(response.data.message);
        onAttendanceMarked();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      const errorMessage = error.response?.data?.detail || 'Failed to mark attendance';
      toast.error(errorMessage);
      setResult({ success: false, message: errorMessage });
      setShowResult(true);
    } finally {
      setIsMarking(false);
      // Auto hide result after 5 seconds
      setTimeout(() => setShowResult(false), 5000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold text-gray-800">School Attendance</h1>
        <p className="text-gray-600">Position your face in front of the camera</p>
      </div>
      
      <Card className="mx-auto max-w-2xl">
        <CardHeader className="text-center">
          <CardTitle className="flex items-center justify-center space-x-2 text-xl">
            <CheckCircle className="w-6 h-6 text-green-600" />
            <span>Face Recognition Attendance</span>
          </CardTitle>
          <CardDescription>
            Look directly at the camera and click "Take Photo" to mark your attendance
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex justify-center">
            <WebcamCapture 
              onCapture={handleImageCapture} 
              isCapturing={isMarking}
            />
          </div>
          
          {showResult && result && (
            <Alert className={`${result.success ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'} animate-in slide-in-from-bottom-4`}>
              <AlertDescription>
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    {result.success ? (
                      <CheckCircle className="w-5 h-5 text-green-600" />
                    ) : (
                      <div className="w-5 h-5 rounded-full bg-red-500"></div>
                    )}
                    <p className="font-medium">{result.message}</p>
                  </div>
                  
                  {result.student && (
                    <div className="bg-white p-3 rounded border">
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div><strong>Student:</strong> {result.student.name}</div>
                        <div><strong>Roll Number:</strong> {result.student.roll_number}</div>
                        <div><strong>Confidence:</strong> {(result.confidence * 100).toFixed(1)}%</div>
                        <div><strong>Time:</strong> {new Date().toLocaleTimeString()}</div>
                      </div>
                    </div>
                  )}
                </div>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

// Student Registration Component
const StudentRegistration = ({ onStudentAdded }) => {
  const [student, setStudent] = useState({ name: '', roll_number: '' });
  const [capturedImage, setCapturedImage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCamera, setShowCamera] = useState(false);

  const handleImageCapture = (blob) => {
    setCapturedImage(blob);
    setShowCamera(false);
    toast.success('Photo captured successfully!');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!capturedImage) {
      toast.error('Please capture a photo first');
      return;
    }

    setIsSubmitting(true);
    
    try {
      const formData = new FormData();
      formData.append('name', student.name);
      formData.append('roll_number', student.roll_number);
      formData.append('face_image', capturedImage, 'face.jpg');
      
      await axios.post(`${API}/students`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      toast.success('Student registered successfully!');
      setStudent({ name: '', roll_number: '' });
      setCapturedImage(null);
      onStudentAdded();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Registration failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <UserPlus className="w-5 h-5" />
          <span>Register New Student</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">Student Name</Label>
              <Input
                id="name"
                value={student.name}
                onChange={(e) => setStudent({ ...student, name: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="roll_number">Roll Number</Label>
              <Input
                id="roll_number"
                value={student.roll_number}
                onChange={(e) => setStudent({ ...student, roll_number: e.target.value })}
                required
              />
            </div>
          </div>
          
          <div className="space-y-2">
            <Label>Face Photo</Label>
            {!showCamera && !capturedImage && (
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setShowCamera(true)}
                className="w-full"
              >
                <Camera className="w-4 h-4 mr-2" />
                Take Photo
              </Button>
            )}
            
            {showCamera && (
              <div className="flex justify-center">
                <WebcamCapture 
                  onCapture={handleImageCapture} 
                  isCapturing={isSubmitting}
                />
              </div>
            )}
            
            {capturedImage && !showCamera && (
              <div className="flex items-center justify-between p-3 bg-green-50 rounded border">
                <span className="text-green-700 flex items-center">
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Photo captured successfully
                </span>
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm"
                  onClick={() => setShowCamera(true)}
                >
                  Retake
                </Button>
              </div>
            )}
          </div>
          
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Registering...' : 'Register Student'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};

// Main Dashboard Component
const Dashboard = () => {
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('attendance');

  const fetchData = async () => {
    try {
      const [studentsRes, attendanceRes, statsRes] = await Promise.all([
        axios.get(`${API}/students`),
        axios.get(`${API}/attendance`),
        axios.get(`${API}/attendance/stats`)
      ]);
      
      setStudents(studentsRes.data);
      setAttendance(attendanceRes.data);
      setStats(statsRes.data);
    } catch (error) {
      toast.error('Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading system...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="max-w-6xl mx-auto px-4 py-6">
        {/* Main Attendance Interface */}
        {activeTab === 'attendance' && (
          <div className="space-y-6">
            <AttendanceMarking onAttendanceMarked={fetchData} />
            
            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Today's Attendance</p>
                      <p className="text-2xl font-bold text-green-600">{stats.today_present || 0}</p>
                    </div>
                    <CheckCircle className="h-8 w-8 text-green-600" />
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Total Students</p>
                      <p className="text-2xl font-bold text-blue-600">{stats.total_students || 0}</p>
                    </div>
                    <Users className="h-8 w-8 text-blue-600" />
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Attendance Rate</p>
                      <p className="text-2xl font-bold text-indigo-600">{stats.attendance_rate || 0}%</p>
                    </div>
                    <BarChart3 className="h-8 w-8 text-indigo-600" />
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Management Interface - Hidden by default, accessible via floating button */}
        {activeTab === 'manage' && (
          <div className="space-y-6">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-gray-800 mb-2">System Management</h2>
              <p className="text-gray-600">Register students and view attendance records</p>
            </div>
            
            <Tabs defaultValue="register" className="space-y-6">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="register">Register Student</TabsTrigger>
                <TabsTrigger value="students">View Students</TabsTrigger>
                <TabsTrigger value="records">Attendance Records</TabsTrigger>
              </TabsList>
              
              <TabsContent value="register">
                <StudentRegistration onStudentAdded={fetchData} />
              </TabsContent>
              
              <TabsContent value="students">
                <Card>
                  <CardHeader>
                    <CardTitle>Registered Students</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {students.map((student) => (
                        <div key={student.id} className="flex justify-between items-center p-3 bg-gray-50 rounded">
                          <div>
                            <p className="font-medium">{student.name}</p>
                            <p className="text-sm text-gray-600">Roll: {student.roll_number}</p>
                          </div>
                          <Badge variant="secondary">Active</Badge>
                        </div>
                      ))}
                      {students.length === 0 && (
                        <p className="text-gray-500 text-center py-4">No students registered yet</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
              
              <TabsContent value="records">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <Calendar className="w-5 h-5" />
                      <span>Attendance Records</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {attendance.slice(0, 20).map((record) => (
                        <div key={record.id} className="flex justify-between items-center p-3 bg-gray-50 rounded">
                          <div>
                            <p className="font-medium">{record.student_name}</p>
                            <p className="text-sm text-gray-600">Roll: {record.student_roll_number}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-medium">{new Date(record.timestamp).toLocaleDateString()}</p>
                            <p className="text-xs text-gray-600">{new Date(record.timestamp).toLocaleTimeString()}</p>
                          </div>
                        </div>
                      ))}
                      {attendance.length === 0 && (
                        <p className="text-gray-500 text-center py-4">No attendance records yet</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        )}

        {/* Floating Management Button */}
        <div className="fixed bottom-6 right-6">
          <Button
            onClick={() => setActiveTab(activeTab === 'attendance' ? 'manage' : 'attendance')}
            className="rounded-full w-14 h-14 shadow-lg"
            size="lg"
          >
            {activeTab === 'attendance' ? <Settings className="w-6 h-6" /> : <CheckCircle className="w-6 h-6" />}
          </Button>
        </div>
      </div>
    </div>
  );
};

// Main App
function App() {
  return (
    <BrowserRouter>
      <div className="App">
        <Routes>
          <Route path="/*" element={<Dashboard />} />
        </Routes>
        <Toaster />
      </div>
    </BrowserRouter>
  );
}

export default App;