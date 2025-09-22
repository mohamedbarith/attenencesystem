import requests
import sys
import json
import io
from datetime import datetime
from PIL import Image
import numpy as np

class FaceRecognitionAPITester:
    def __init__(self, base_url="https://schoolface-1.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.student_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            test_headers.update(headers)
        
        # Remove Content-Type for file uploads
        if files:
            test_headers.pop('Content-Type', None)

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers)
            elif method == 'POST':
                if files:
                    response = requests.post(url, data=data, files=files, headers=test_headers)
                else:
                    response = requests.post(url, json=data, headers=test_headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                except:
                    print(f"   Response: {response.text[:200]}...")
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                print(f"   Response: {response.text[:300]}...")

            return success, response.json() if response.text and response.text.strip() else {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def create_test_image(self):
        """Create a simple test image for face upload"""
        # Create a simple colored image (simulating a face photo)
        img = Image.new('RGB', (200, 200), color='lightblue')
        img_bytes = io.BytesIO()
        img.save(img_bytes, format='JPEG')
        img_bytes.seek(0)
        return img_bytes

    def test_health_check(self):
        """Test health endpoint"""
        success, response = self.run_test(
            "Health Check",
            "GET",
            "health",
            200
        )
        return success

    def test_root_endpoint(self):
        """Test root API endpoint"""
        success, response = self.run_test(
            "Root Endpoint",
            "GET",
            "",
            200
        )
        return success

    def test_admin_register(self):
        """Test admin registration"""
        test_admin = {
            "username": f"test_admin_{datetime.now().strftime('%H%M%S')}",
            "password": "TestPass123!"
        }
        
        success, response = self.run_test(
            "Admin Registration",
            "POST",
            "auth/register",
            200,
            data=test_admin
        )
        return success, test_admin

    def test_admin_login(self, username="admin", password="admin123"):
        """Test admin login and get token"""
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"username": username, "password": password}
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            print(f"   Token obtained: {self.token[:20]}...")
            return True
        return False

    def test_create_student(self):
        """Test student creation with face image"""
        test_image = self.create_test_image()
        
        student_data = {
            'name': f'Test Student {datetime.now().strftime("%H%M%S")}',
            'roll_number': f'ROLL{datetime.now().strftime("%H%M%S")}'
        }
        
        files = {
            'face_image': ('test_face.jpg', test_image, 'image/jpeg')
        }
        
        success, response = self.run_test(
            "Create Student",
            "POST",
            "students",
            200,  # Note: Backend returns 200, not 201 as per model
            data=student_data,
            files=files
        )
        
        if success and 'id' in response:
            self.student_id = response['id']
            print(f"   Student ID: {self.student_id}")
        
        return success

    def test_get_students(self):
        """Test getting all students"""
        success, response = self.run_test(
            "Get Students",
            "GET",
            "students",
            200
        )
        
        if success:
            print(f"   Found {len(response)} students")
        
        return success

    def test_get_student_by_id(self):
        """Test getting specific student by ID"""
        if not self.student_id:
            print("⚠️  Skipping - No student ID available")
            return True
            
        success, response = self.run_test(
            "Get Student by ID",
            "GET",
            f"students/{self.student_id}",
            200
        )
        return success

    def test_mark_attendance(self):
        """Test marking attendance with face image"""
        test_image = self.create_test_image()
        
        files = {
            'face_image': ('attendance_face.jpg', test_image, 'image/jpeg')
        }
        
        success, response = self.run_test(
            "Mark Attendance",
            "POST",
            "attendance/mark",
            200,
            files=files
        )
        
        if success:
            print(f"   Attendance result: {response.get('message', 'No message')}")
            print(f"   Success: {response.get('success', False)}")
        
        return success

    def test_get_attendance(self):
        """Test getting attendance records"""
        success, response = self.run_test(
            "Get Attendance Records",
            "GET",
            "attendance",
            200
        )
        
        if success:
            print(f"   Found {len(response)} attendance records")
        
        return success

    def test_get_attendance_stats(self):
        """Test getting attendance statistics"""
        success, response = self.run_test(
            "Get Attendance Stats",
            "GET",
            "attendance/stats",
            200
        )
        
        if success:
            stats = response
            print(f"   Today Present: {stats.get('today_present', 0)}")
            print(f"   Total Students: {stats.get('total_students', 0)}")
            print(f"   Attendance Rate: {stats.get('attendance_rate', 0)}%")
        
        return success

    def test_delete_student(self):
        """Test deleting a student"""
        if not self.student_id:
            print("⚠️  Skipping - No student ID available")
            return True
            
        success, response = self.run_test(
            "Delete Student",
            "DELETE",
            f"students/{self.student_id}",
            200
        )
        return success

def main():
    print("🚀 Starting Face Recognition Attendance System API Tests")
    print("=" * 60)
    
    tester = FaceRecognitionAPITester()
    
    # Test sequence
    tests = [
        ("Health Check", tester.test_health_check),
        ("Root Endpoint", tester.test_root_endpoint),
        ("Admin Login", lambda: tester.test_admin_login()),
        ("Create Student", tester.test_create_student),
        ("Get Students", tester.test_get_students),
        ("Get Student by ID", tester.test_get_student_by_id),
        ("Mark Attendance", tester.test_mark_attendance),
        ("Get Attendance Records", tester.test_get_attendance),
        ("Get Attendance Stats", tester.test_get_attendance_stats),
        ("Delete Student", tester.test_delete_student),
    ]
    
    # Run all tests
    for test_name, test_func in tests:
        try:
            result = test_func()
            if not result:
                print(f"⚠️  {test_name} failed but continuing...")
        except Exception as e:
            print(f"❌ {test_name} crashed: {str(e)}")
    
    # Print final results
    print("\n" + "=" * 60)
    print(f"📊 FINAL RESULTS:")
    print(f"   Tests Run: {tester.tests_run}")
    print(f"   Tests Passed: {tester.tests_passed}")
    print(f"   Success Rate: {(tester.tests_passed/max(tester.tests_run, 1)*100):.1f}%")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())