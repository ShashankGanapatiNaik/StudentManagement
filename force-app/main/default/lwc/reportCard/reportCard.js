import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getAllStudents     from '@salesforce/apex/ResultController.getAllStudents';
import addResult         from '@salesforce/apex/ResultController.addResult';
import getStudentResults from '@salesforce/apex/ResultController.getStudentResults';
import publishResults    from '@salesforce/apex/ResultController.publishResults';

const RESULT_COLUMNS = [
    { label: 'Subject',    fieldName: 'Subject_Name__c',  type: 'text'    },
    { label: 'Exam Type',  fieldName: 'Exam_Type__c',     type: 'text'    },
    { label: 'Marks',      fieldName: 'Marks_Obtained__c',type: 'number'  },
    { label: 'Total',      fieldName: 'Total_Marks__c',   type: 'number'  },
    { label: 'Percentage', fieldName: 'Percentage__c',    type: 'percent',
      typeAttributes: { minimumFractionDigits: 1 }
    },
    {
        label: 'Grade',
        fieldName: 'Grade__c',
        type: 'text',
        cellAttributes: {
            class: { fieldName: 'gradeClass' },
            alignment: 'center'
        }
    },
    {
        label: 'Published',
        fieldName: 'Published__c',
        type: 'boolean'
    }
];

export default class ReportCard extends LightningElement {

    @track selectedStudent = '';
    @track filterStudent   = '';
    @track subjectName     = '';
    @track examType        = 'Final Exam';
    @track totalMarks      = 100;
    @track marksObtained   = '';
    @track studentOptions  = [];
    @track resultRecords   = [];
    @track isLoading       = false;
    @track isLoadingResults = false;
    @track message         = '';
    @track isSuccess       = false;

    resultColumns = RESULT_COLUMNS;

    examTypeOptions = [
        { label: 'Unit Test 1',  value: 'Unit Test 1'  },
        { label: 'Unit Test 2',  value: 'Unit Test 2'  },
        { label: 'Midterm Exam', value: 'Midterm Exam' },
        { label: 'Final Exam',   value: 'Final Exam'   },
        { label: 'Practical',    value: 'Practical'    }
    ];

    @wire(getAllStudents)
    wiredStudents({ data, error }) {
        if (data) {
            this.studentOptions = data.map(s => ({
                label: s.Name + ' (' +
                       (s.Student_ID__c || 'N/A') + ')',
                value: s.Id
            }));
        }
    }

    // Grade preview computed properties
    get showGradePreview() {
        return this.marksObtained !== '' &&
               this.totalMarks > 0;
    }

    get previewPct() {
        if (!this.marksObtained || !this.totalMarks)
            return 0;
        return ((this.marksObtained /
                 this.totalMarks) * 100)
               .toFixed(1);
    }

    get previewGrade() {
        const p = parseFloat(this.previewPct);
        if (p >= 90) return 'A+';
        if (p >= 80) return 'A';
        if (p >= 70) return 'B';
        if (p >= 60) return 'C';
        if (p >= 50) return 'D';
        return 'F';
    }

    get gradeClass() {
        const g = this.previewGrade;
        if (g === 'A+' || g === 'A')
            return 'grade-badge grade-a';
        if (g === 'B')
            return 'grade-badge grade-b';
        if (g === 'C' || g === 'D')
            return 'grade-badge grade-c';
        return 'grade-badge grade-f';
    }

    get messageClass() {
        return this.isSuccess
            ? 'slds-notify slds-notify_toast ' +
              'slds-theme_success slds-m-bottom_small'
            : 'slds-notify slds-notify_toast ' +
              'slds-theme_error slds-m-bottom_small';
    }

    get hasResults() {
        return this.resultRecords &&
               this.resultRecords.length > 0;
    }

    get noResults() {
        return !this.resultRecords ||
                this.resultRecords.length === 0;
    }

    get averagePercentage() {
        if (!this.hasResults) return 0;
        const total = this.resultRecords.reduce(
            (sum, r) => sum + (r.Percentage__c || 0), 0
        );
        return (total / this.resultRecords.length)
               .toFixed(1);
    }

    get overallGrade() {
        const p = parseFloat(this.averagePercentage);
        if (p >= 90) return 'A+';
        if (p >= 80) return 'A';
        if (p >= 70) return 'B';
        if (p >= 60) return 'C';
        if (p >= 50) return 'D';
        return 'F';
    }

    get overallGradeClass() {
        const g = this.overallGrade;
        if (g === 'A+' || g === 'A')
            return 'summary-value slds-text-color_success';
        if (g === 'F')
            return 'summary-value slds-text-color_error';
        return 'summary-value';
    }

    get passFailResult() {
        return parseFloat(this.averagePercentage) >= 50
            ? 'PASS' : 'FAIL';
    }

    get resultCardClass() {
        const base = 'summary-card ';
        return parseFloat(this.averagePercentage) >= 50
            ? base + 'card-pass'
            : base + 'card-fail';
    }

    handleStudentChange(e) {
        this.selectedStudent = e.detail.value;
    }
    handleExamTypeChange(e) {
        this.examType = e.detail.value;
    }
    handleSubjectChange(e) {
        this.subjectName = e.target.value;
    }
    handleTotalMarksChange(e) {
        this.totalMarks = parseInt(e.target.value);
    }
    handleMarksChange(e) {
        this.marksObtained = parseInt(e.target.value);
    }

    handleFilterStudentChange(e) {
        this.filterStudent = e.detail.value;
        this.loadResults();
    }

    loadResults() {
        if (!this.filterStudent) return;
        this.isLoadingResults = true;

        getStudentResults({ studentId: this.filterStudent })
            .then(data => {
                this.resultRecords = data.map(r => ({
                    ...r,
                    gradeClass: this.getGradeClass(
                        r.Grade__c
                    )
                }));
            })
            .catch(error => {
                this.showToast('Error',
                    error.body?.message ||
                    'Failed to load results.', 'error');
            })
            .finally(() => {
                this.isLoadingResults = false;
            });
    }

    getGradeClass(grade) {
        if (grade === 'A+' || grade === 'A')
            return 'slds-text-color_success';
        if (grade === 'F')
            return 'slds-text-color_error';
        return '';
    }

    handleAddResult() {
        if (!this.selectedStudent ||
            !this.subjectName ||
            this.marksObtained === '') {
            this.showToast('Validation',
                'Please fill all fields.', 'warning');
            return;
        }

        this.isLoading = true;
        this.message   = '';

        addResult({
            studentId:    this.selectedStudent,
            subjectName:  this.subjectName,
            marksObtained: parseInt(this.marksObtained),
            totalMarks:   parseInt(this.totalMarks),
            examType:     this.examType
        })
        .then(result => {
            this.isSuccess = true;
            this.message   = result;
            this.showToast('Success', result, 'success');
            this.resetForm();
            if (this.filterStudent ===
                this.selectedStudent) {
                this.loadResults();
            }
        })
        .catch(error => {
            this.isSuccess = false;
            this.message   =
                error.body?.message || 'Error occurred.';
            this.showToast('Error',
                this.message, 'error');
        })
        .finally(() => {
            this.isLoading = false;
        });
    }

    handlePublishAll() {
        const ids = this.resultRecords.map(r => r.Id);

        publishResults({ resultIds: ids })
            .then(result => {
                this.showToast(
                    'Published!', result, 'success'
                );
                this.loadResults();
            })
            .catch(error => {
                this.showToast('Error',
                    error.body?.message ||
                    'Failed to publish.', 'error');
            });
    }

    resetForm() {
        this.selectedStudent = '';
        this.subjectName     = '';
        this.marksObtained   = '';
        this.totalMarks      = 100;
        this.examType        = 'Final Exam';
    }

    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({ title, message, variant })
        );
    }
}