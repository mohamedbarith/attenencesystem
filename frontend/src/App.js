import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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
import { Users, Camera, CheckCircle, UserPlus, BarChart3, Calendar } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Auth Context
const AuthContext = React.createContext();

const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [token, setToken] = useState(localStorage.getItem('token'));

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      setIsAuthenticated(true);
    }
  }, [token]);

  const login = (newToken) => {
    localStorage.setItem('token', newToken);
    axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
    setToken(newToken);
    setIsAuthenticated(true);
  };

  const logout = () => {
    localStorage.removeItem('token');
    delete axios.defaults.headers.common['Authorization'];
    setToken(null);
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

const useAuth = () => React.useContext(AuthContext);

// Login Component
const Login = () => {
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      const response = await axios.post(`${API}/auth/login`, credentials);
      login(response.data.access_token);
      toast.success('Login successful!');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold text-gray-800">School Attendance</CardTitle>
          <CardDescription>Face Recognition System</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                type="text"
                value={credentials.username}
                onChange={(e) => setCredentials({ ...credentials, username: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={credentials.password}
                onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Logging in...' : 'Login'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

// Webcam Component
const WebcamCapture = ({ onCapture, isCapturing }) => {
  const videoRef = useRef();
  const canvasRef = useRef();
  const [stream, setStream] = useState(null);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480 } 
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (error) {
      toast.error('Camera access denied or not available');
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
    
    if (canvas && video) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0);
      
      canvas.toBlob((blob) => {
        onCapture(blob);
      }, 'image/jpeg', 0.8);
    }
  };

  return (
    <div className="flex flex-col items-center space-y-4">
      <div className="relative">
        <video
          ref={videoRef}
          autoPlay
          muted
          className="w-80 h-60 bg-gray-200 rounded-lg"
        />
        <canvas ref={canvasRef} className="hidden" />
      </div>
      <Button 
        onClick={capturePhoto} 
        disabled={isCapturing}
        className="flex items-center space-x-2"
      >
        <Camera className="w-4 h-4" />
        <span>{isCapturing ? 'Processing...' : 'Capture Photo'}</span>
      </Button>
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
              <WebcamCapture 
                onCapture={handleImageCapture} 
                isCapturing={isSubmitting}
              />
            )}
            
            {capturedImage && !showCamera && (
              <div className="flex items-center justify-between p-2 bg-green-50 rounded">
                <span className="text-green-700">Photo captured ✓</span>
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

// Attendance Marking Component
const AttendanceMarking = ({ onAttendanceMarked }) => {
  const [isMarking, setIsMarking] = useState(false);
  const [result, setResult] = useState(null);

  const handleImageCapture = async (blob) => {
    setIsMarking(true);
    setResult(null);
    
    try {
      const formData = new FormData();
      formData.append('face_image', blob, 'attendance.jpg');
      
      const response = await axios.post(`${API}/attendance/mark`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      setResult(response.data);
      
      if (response.data.success) {
        toast.success(response.data.message);
        onAttendanceMarked();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error('Failed to mark attendance');
      setResult({ success: false, message: 'Failed to mark attendance' });
    } finally {
      setIsMarking(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <CheckCircle className="w-5 h-5" />
          <span>Mark Attendance</span>
        </CardTitle>
        <CardDescription>
          Position your face in front of the camera and click capture
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <WebcamCapture 
          onCapture={handleImageCapture} 
          isCapturing={isMarking}
        />
        
        {result && (
          <Alert className={result.success ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}>
            <AlertDescription>
              <div className="space-y-2">
                <p>{result.message}</p>
                {result.student && (
                  <div className="text-sm">
                    <p><strong>Student:</strong> {result.student.name}</p>
                    <p><strong>Roll Number:</strong> {result.student.roll_number}</p>
                    <p><strong>Confidence:</strong> {(result.confidence * 100).toFixed(1)}%</p>
                  </div>
                )}
              </div>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
};

// Dashboard Component
const Dashboard = () => {
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const { logout } = useAuth();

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
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <Users className="w-8 h-8 text-blue-600" />
              <h1 className="text-2xl font-bold text-gray-900">School Attendance System</h1>
            </div>
            <Button variant="outline" onClick={logout}>
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Today's Attendance</CardTitle>
              <CheckCircle className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.today_present || 0}</div>
              <p className="text-xs text-muted-foreground">
                {stats.attendance_rate || 0}% attendance rate
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Students</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total_students || 0}</div>
              <p className="text-xs text-muted-foreground">
                Active registrations
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">System Status</CardTitle>
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">Active</div>
              <p className="text-xs text-muted-foreground">
                Face recognition ready
              </p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="attendance" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="attendance">Mark Attendance</TabsTrigger>
            <TabsTrigger value="students">Manage Students</TabsTrigger>
            <TabsTrigger value="records">View Records</TabsTrigger>
          </TabsList>
          
          <TabsContent value="attendance">
            <AttendanceMarking onAttendanceMarked={fetchData} />
          </TabsContent>
          
          <TabsContent value="students" className="space-y-6">
            <StudentRegistration onStudentAdded={fetchData} />
            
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
      </main>
    </div>
  );
};

// Main App
function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="App">
          <Routes>
            <Route path="/" element={<AppRouter />} />
            <Route path="/login" element={<AppRouter />} />
            <Route path="/dashboard" element={<AppRouter />} />
          </Routes>
          <Toaster />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

const AppRouter = () => {
  const { isAuthenticated } = useAuth();
  
  if (!isAuthenticated) {
    return <Login />;
  }
  
  return <Dashboard />;
};

export default App;