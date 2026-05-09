// registerStudent/registerStudent.js
import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getAllCourses    from '@salesforce/apex/StudentManagementController.getAllCourses';
import registerStudent from '@salesforce/apex/StudentManagementController.registerStudent';

export default class RegisterStudent extends LightningElement {

    // ── Tracked state ──────────────────────────────────────
    @track studentName    = '';
    @track email          = '';
    @track phone = '';
    @track selectedCourse = '';
    @track courseOptions  = [];
    @track isLoading      = false;
    @track message        = '';
    @track isSuccess      = false;

    // ── Wire: Load courses on component mount ──────────────
    @wire(getAllCourses)
    wiredCourses({ data, error }) {
        if (data) {
            this.courseOptions = data.map(course => ({
                label: course.Name,
                value: course.Id
            }));
        } else if (error) {
            this.showToast(
                'Error',
                'Failed to load courses.',
                'error'
            );
        }
    }

    // ── Input handlers ─────────────────────────────────────
    handleNameChange(event) {
        this.studentName = event.target.value;
    }
    handlePhoneChange(event) {
    this.phone = event.target.value;
}

    handleEmailChange(event) {
        this.email = event.target.value;
    }

    handleCourseChange(event) {
        this.selectedCourse = event.detail.value;
    }

    // ── Message banner CSS ─────────────────────────────────
    get messageClass() {
        return this.isSuccess
            ? 'slds-notify slds-notify_toast ' +
              'slds-theme_success slds-m-bottom_small'
            : 'slds-notify slds-notify_toast ' +
              'slds-theme_error slds-m-bottom_small';
    }

    get messageIcon() {
        return this.isSuccess
            ? 'utility:success'
            : 'utility:error';
    }

    // ── Form validation ────────────────────────────────────
    validateForm() {
        if (!this.studentName.trim()) {
            this.showToast(
                'Validation Error',
                'Student Name is required.',
                'warning'
            );
            return false;
        }
        if (!this.phone.trim()) {
            this.showToast(
                'Validation Error',
                'Phone Number is required.',
                'warning'
            );
            return false;
        }
        if (!this.email.trim()) {
            this.showToast(
                'Validation Error',
                'Email is required.',
                'warning'
            );
            return false;
        }
        if (!this.selectedCourse) {
            this.showToast(
                'Validation Error',
                'Please select a Course.',
                'warning'
            );
            return false;
        }
        return true;
    }

    // ── Register Student ───────────────────────────────────
    handleRegister() {
        if (!this.validateForm()) return;

        this.isLoading = true;
        this.message   = '';

        // ✅ FIXED: now matches controller (3 params, no phone)
       registerStudent({
    studentName : this.studentName,
    email       : this.email,
    courseId    : this.selectedCourse,
    phone       : this.phone   // ✅ FIX
})
        .then(result => {
            this.isSuccess = true;
            this.message   = result;
            this.showToast(
                'Success',
                'Student registered! Welcome email sent.',
                'success'
            );
            this.resetForm();
        })
        .catch(error => {
            this.isSuccess = false;
            this.message   =
                error.body?.message || 'An error occurred.';
            this.showToast(
                'Error',
                this.message,
                'error'
            );
        })
        .finally(() => {
            this.isLoading = false;
        });
    }

    // ── Reset form ─────────────────────────────────────────
    resetForm() {
        this.studentName    = '';
        this.email          = '';
        this.phone          = '';
        this.selectedCourse = '';
    }

    // ── Toast helper ───────────────────────────────────────
    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({ title, message, variant })
        );
    }
}