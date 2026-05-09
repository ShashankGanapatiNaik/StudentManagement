import { LightningElement } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';

export default class MainMenu extends NavigationMixin(LightningElement) {

    goToStudents() {
        this.navigate('Student_Dashboard');   // API name
    }

    goToAttendance() {
        this.navigate('Attendance_Page');     // API name
    }

    goToFee() {
        this.navigate('Fee_Management_Page'); // API name
    }
    goToMarks() {
        this.navigate('reportCard'); // API name
    }

    navigate(pageApiName) {
        this[NavigationMixin.Navigate]({
            type: 'standard__navItemPage',
            attributes: {
                apiName: pageApiName
            }
        });
    }
}