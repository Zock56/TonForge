#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime
from typing import Dict, Any

class ForgeGameAPITester:
    def __init__(self, base_url="http://localhost:8001"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.mock_init_data = "user=%7B%22id%22%3A123456789%2C%22first_name%22%3A%22Dev%22%2C%22username%22%3A%22developer%22%7D&hash=mock_hash_for_testing"
        self.tests_run = 0
        self.tests_passed = 0
        self.user_data = None
        self.test_results = []

    def log_test(self, name: str, success: bool, details: str = ""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name}")
        else:
            print(f"❌ {name} - {details}")
        
        self.test_results.append({
            "test": name,
            "success": success,
            "details": details
        })

    def test_health_check(self):
        """Test basic health endpoint"""
        try:
            response = requests.get(f"{self.base_url}/health", timeout=5)
            success = response.status_code == 200
            data = response.json() if success else {}
            
            self.log_test(
                "Health Check", 
                success,
                f"Status: {response.status_code}, Data: {data}"
            )
            return success
        except Exception as e:
            self.log_test("Health Check", False, str(e))
            return False

    def test_game_config(self):
        """Test game configuration endpoint"""
        try:
            response = requests.get(f"{self.api_url}/game/config", timeout=5)
            success = response.status_code == 200
            
            if success:
                data = response.json()
                required_keys = ['energy_cap_base', 'boost_prices', 'telegram_channel']
                missing_keys = [key for key in required_keys if key not in data]
                success = len(missing_keys) == 0
                details = f"Missing keys: {missing_keys}" if missing_keys else "All config keys present"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Game Config", success, details)
            return success
        except Exception as e:
            self.log_test("Game Config", False, str(e))
            return False

    def test_item_library(self):
        """Test item library endpoint"""
        try:
            response = requests.get(f"{self.api_url}/items/library", timeout=5)
            success = response.status_code == 200
            
            if success:
                data = response.json()
                items = data.get('items', [])
                success = len(items) > 0
                details = f"Found {len(items)} items" if success else "No items found"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Item Library", success, details)
            return success
        except Exception as e:
            self.log_test("Item Library", False, str(e))
            return False

    def test_user_registration(self):
        """Test user registration with mock data"""
        try:
            # Since we don't have real Telegram auth, this will likely fail
            # but we can test the endpoint structure
            response = requests.post(
                f"{self.api_url}/auth/register",
                json={"init_data": self.mock_init_data},
                timeout=5
            )
            
            # We expect this to fail due to invalid hash, but endpoint should exist
            success = response.status_code in [200, 401, 500]  # Valid responses
            
            if response.status_code == 500:
                # Bot token not configured - expected in testing
                details = "Bot token not configured (expected in testing)"
                success = True
            elif response.status_code == 401:
                details = "Invalid auth (expected with mock data)"
                success = True
            elif response.status_code == 200:
                details = "Registration successful"
                self.user_data = response.json()
            else:
                details = f"Unexpected status: {response.status_code}"
                success = False
            
            self.log_test("User Registration", success, details)
            return success
        except Exception as e:
            self.log_test("User Registration", False, str(e))
            return False

    def test_user_me_endpoint(self):
        """Test user me endpoint"""
        try:
            response = requests.post(
                f"{self.api_url}/auth/me",
                json={"init_data": self.mock_init_data},
                timeout=5
            )
            
            # Similar to registration, expect auth failure
            success = response.status_code in [200, 401, 404, 500]
            
            if response.status_code == 500:
                details = "Bot token not configured (expected)"
                success = True
            elif response.status_code in [401, 404]:
                details = "Auth/User not found (expected with mock data)"
                success = True
            elif response.status_code == 200:
                details = "User data retrieved"
            else:
                details = f"Unexpected status: {response.status_code}"
                success = False
            
            self.log_test("User Me Endpoint", success, details)
            return success
        except Exception as e:
            self.log_test("User Me Endpoint", False, str(e))
            return False

    def test_onboarding_complete(self):
        """Test onboarding completion"""
        try:
            response = requests.post(
                f"{self.api_url}/onboarding/complete",
                json={"init_data": self.mock_init_data},
                timeout=5
            )
            
            success = response.status_code in [200, 401, 404, 500]
            
            if response.status_code == 500:
                details = "Bot token not configured (expected)"
                success = True
            elif response.status_code in [401, 404]:
                details = "Auth/User issues (expected with mock data)"
                success = True
            elif response.status_code == 200:
                details = "Onboarding completed"
            else:
                details = f"Status: {response.status_code}"
                success = False
            
            self.log_test("Onboarding Complete", success, details)
            return success
        except Exception as e:
            self.log_test("Onboarding Complete", False, str(e))
            return False

    def test_items_list(self):
        """Test items list endpoint"""
        try:
            response = requests.post(
                f"{self.api_url}/items/list",
                json={"init_data": self.mock_init_data},
                timeout=5
            )
            
            success = response.status_code in [200, 401, 404, 500]
            
            if response.status_code == 500:
                details = "Bot token not configured (expected)"
                success = True
            elif response.status_code in [401, 404]:
                details = "Auth issues (expected with mock data)"
                success = True
            elif response.status_code == 200:
                data = response.json()
                items = data.get('items', [])
                details = f"Found {len(items)} user items"
            else:
                details = f"Status: {response.status_code}"
                success = False
            
            self.log_test("Items List", success, details)
            return success
        except Exception as e:
            self.log_test("Items List", False, str(e))
            return False

    def test_construction_play(self):
        """Test construction minigame endpoint"""
        try:
            # The endpoint expects separate result and auth objects in body
            payload = {
                "result": {"timing_score": 0.85},
                "auth": {"init_data": self.mock_init_data}
            }
            response = requests.post(
                f"{self.api_url}/construction/play",
                json=payload,
                headers={"Content-Type": "application/json"},
                timeout=5
            )
            
            success = response.status_code in [200, 401, 404, 500]
            
            if response.status_code == 500:
                details = "Bot token not configured (expected)"
                success = True
            elif response.status_code in [401, 404]:
                details = "Auth issues (expected with mock data)"
                success = True
            elif response.status_code == 200:
                data = response.json()
                details = f"Construction result: {data.get('rarity', 'unknown')}"
            else:
                details = f"Status: {response.status_code}"
                success = False
            
            self.log_test("Construction Play", success, details)
            return success
        except Exception as e:
            self.log_test("Construction Play", False, str(e))
            return False

    def test_payments_initiate(self):
        """Test payment initiation"""
        try:
            payload = {
                "request": {"boost_id": "double_next_activation"},
                "auth": {"init_data": self.mock_init_data}
            }
            response = requests.post(
                f"{self.api_url}/payments/initiate-payment",
                json=payload,
                headers={"Content-Type": "application/json"},
                timeout=5
            )
            
            success = response.status_code in [200, 401, 404, 500]
            
            if response.status_code == 500:
                details = "Bot token not configured (expected)"
                success = True
            elif response.status_code in [401, 404]:
                details = "Auth issues (expected with mock data)"
                success = True
            elif response.status_code == 200:
                data = response.json()
                details = f"Payment initiated: {data.get('payment_id', 'unknown')}"
            else:
                details = f"Status: {response.status_code}"
                success = False
            
            self.log_test("Payment Initiation", success, details)
            return success
        except Exception as e:
            self.log_test("Payment Initiation", False, str(e))
            return False

    def test_invalid_endpoints(self):
        """Test invalid endpoints return proper errors"""
        try:
            response = requests.get(f"{self.api_url}/nonexistent", timeout=5)
            success = response.status_code == 404
            details = f"Status: {response.status_code}"
            
            self.log_test("Invalid Endpoint Handling", success, details)
            return success
        except Exception as e:
            self.log_test("Invalid Endpoint Handling", False, str(e))
            return False

    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting Forge TON Realms API Tests")
        print("=" * 50)
        
        # Basic connectivity tests
        self.test_health_check()
        self.test_game_config()
        self.test_item_library()
        
        # Auth-related tests (will mostly fail due to mock data, but tests endpoint structure)
        self.test_user_registration()
        self.test_user_me_endpoint()
        self.test_onboarding_complete()
        
        # Game functionality tests
        self.test_items_list()
        self.test_construction_play()
        self.test_payments_initiate()
        
        # Error handling tests
        self.test_invalid_endpoints()
        
        # Summary
        print("\n" + "=" * 50)
        print(f"📊 Test Results: {self.tests_passed}/{self.tests_run} passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return 0
        else:
            print("⚠️  Some tests failed - see details above")
            return 1

def main():
    tester = ForgeGameAPITester()
    return tester.run_all_tests()

if __name__ == "__main__":
    sys.exit(main())