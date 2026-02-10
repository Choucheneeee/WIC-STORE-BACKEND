// test-auth-endpoints.js
import fetch from 'node-fetch';

const API_URL = 'http://localhost:9876/api/auth';

async function testAuth() {
  console.log('Testing authentication endpoints...\n');
  
  // Test registration
  console.log('1. Testing registration...');
  try {
    const registerResponse = await fetch(`${API_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `test${Date.now()}@example.com`,
        password: 'password123',
        confirmPassword: 'password123',
        phone: '1234567890'
      })
    });
    
    const registerResult = await registerResponse.json();
    console.log('Registration:', registerResponse.status, registerResult);
    
  } catch (error) {
    console.error('Registration error:', error.message);
  }
  
  // Test login with existing test user
  console.log('\n2. Testing login...');
  try {
    const loginResponse = await fetch(`${API_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'test@example.com',
        password: 'password123'
      })
    });
    
    const loginResult = await loginResponse.json();
    console.log('Login:', loginResponse.status, loginResult);
    
  } catch (error) {
    console.error('Login error:', error.message);
  }
  
  console.log('\n✅ Test complete!');
}

testAuth();
